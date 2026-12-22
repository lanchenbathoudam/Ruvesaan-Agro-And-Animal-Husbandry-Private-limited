"""Password change and password reset (email link) endpoints."""
import logging

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import transaction
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.audit.utils import log_audit_event

from .cookies import set_auth_cookies
from .models import User
from .views import revoke_all_tokens

logger = logging.getLogger(__name__)

RESET_REQUEST_REPLY = 'If an account uses that email address, a reset link has been sent. It stays valid for a limited time.'
INVALID_LINK = 'This reset link is invalid or has expired. Request a new one.'


def _check_new_password(password: str, user: User) -> str:
    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(list(exc.messages))
    return password


def _unlock_login(user: User) -> None:
    """A successful reset also clears any django-axes lockout so the person can sign in straight away."""
    try:
        from axes.utils import reset
        reset(username=user.username)
    except Exception:  # lockout bookkeeping must never break a password change
        logger.warning('Could not clear login lockout for user %s', user.pk, exc_info=True)


class PasswordChangeSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    new_password = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate_old_password(self, value):
        if not self.context['request'].user.check_password(value):
            raise serializers.ValidationError('Your current password is incorrect.')
        return value

    def validate(self, attrs):
        user = self.context['request'].user
        if attrs['new_password'] == attrs['old_password']:
            raise serializers.ValidationError({'new_password': ['The new password must be different from the current one.']})
        try:
            _check_new_password(attrs['new_password'], user)
        except serializers.ValidationError as exc:
            raise serializers.ValidationError({'new_password': exc.detail})
        return attrs


class PasswordChangeView(APIView):
    """POST /api/auth/password/change/ - signed-in user sets a new password.

    All older refresh tokens are blacklisted (other devices are signed out) and a fresh
    access/refresh pair is set as cookies so the current device stays signed in.
    """
    permission_classes = [permissions.IsAuthenticated]
    throttle_scope = 'password_change'

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        with transaction.atomic():
            user.set_password(serializer.validated_data['new_password'])
            user.save(update_fields=['password'])
            revoked = revoke_all_tokens(user)
            log_audit_event(request, entity='User', record_id=str(user.pk), action='UPDATE',
                            change_summary={'event': 'PASSWORD_CHANGED', 'label': user.username, 'sessions_revoked': revoked})
        refresh = RefreshToken.for_user(user)
        response = Response({'detail': 'Password changed.'})
        set_auth_cookies(response, str(refresh.access_token), str(refresh))
        return response


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


def _reset_link(user: User) -> str:
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    return f"{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}"


def send_reset_email(user: User) -> None:
    minutes = max(1, settings.PASSWORD_RESET_TIMEOUT // 60)
    send_mail(
        subject='Reset your DairyTrack password',
        message=(
            f"Hello {user.get_full_name() or user.username},\n\n"
            f"We received a request to reset the password for your DairyTrack account "
            f"(username: {user.username}).\n\n"
            f"Open this link to choose a new password. It works once and expires in {minutes} minutes:\n"
            f"{_reset_link(user)}\n\n"
            "If you did not ask for this, you can ignore this email. Your password will not change."
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )


class PasswordResetRequestView(APIView):
    """POST /api/auth/password/reset/ {email}. Always answers the same way, so it cannot be used to find accounts."""
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'password_reset'

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email'].strip()
        for user in User.objects.filter(email__iexact=email, is_active=True):
            if not user.has_usable_password():
                continue
            try:
                send_reset_email(user)
            except Exception:
                logger.exception('Could not send password reset email to user %s', user.pk)
        return Response({'detail': RESET_REQUEST_REPLY})


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, style={'input_type': 'password'})

    def validate(self, attrs):
        try:
            user = User.objects.get(pk=force_str(urlsafe_base64_decode(attrs['uid'])), is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            raise serializers.ValidationError({'detail': INVALID_LINK})
        if not default_token_generator.check_token(user, attrs['token']):
            raise serializers.ValidationError({'detail': INVALID_LINK})
        try:
            _check_new_password(attrs['new_password'], user)
        except serializers.ValidationError as exc:
            raise serializers.ValidationError({'new_password': exc.detail})
        attrs['user'] = user
        return attrs


class PasswordResetConfirmView(APIView):
    """POST /api/auth/password/reset/confirm/ {uid, token, new_password}. The link works once."""
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'password_reset_confirm'

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        with transaction.atomic():
            user.set_password(serializer.validated_data['new_password'])
            user.save(update_fields=['password'])  # changing the hash also invalidates this token
            revoked = revoke_all_tokens(user)
            log_audit_event(request, entity='User', record_id=str(user.pk), action='UPDATE',
                            change_summary={'event': 'PASSWORD_RESET_COMPLETED', 'label': user.username, 'sessions_revoked': revoked})
        _unlock_login(user)
        return Response({'detail': 'Password updated. You can now sign in.'}, status=status.HTTP_200_OK)
