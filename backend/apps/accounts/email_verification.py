"""Email verification for public self-registration."""
import logging

from django.conf import settings
from django.core import signing
from django.core.cache import cache
from django.core.mail import send_mail
from django.db.models import Q
from rest_framework import permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.utils import log_audit_event

from .models import User

logger = logging.getLogger(__name__)

SALT = 'dairytrack.email-verification'
RESEND_COOLDOWN_SECONDS = 60
RESEND_REPLY = 'If an unverified account matches, a new verification link has been sent.'
INVALID_LINK = 'This verification link is invalid or has expired. Request a new one from the sign-in page.'
NOT_VERIFIED_MESSAGE = 'Please verify your email address first. Check your inbox for the verification link.'


def make_token(user: User) -> str:
    """Signed token tied to the user id and the email address (changing the email voids old links)."""
    return signing.dumps({'uid': user.pk, 'email': user.email.strip().lower()}, salt=SALT)


def verification_link(user: User) -> str:
    return f"{settings.FRONTEND_URL}/verify-email?token={make_token(user)}"


def send_verification_email(user: User) -> None:
    hours = max(1, settings.EMAIL_VERIFICATION_TIMEOUT // 3600)
    send_mail(
        subject='Verify your DairyTrack email address',
        message=(
            f"Hello {user.get_full_name() or user.username},\n\n"
            "Thanks for signing up to DairyTrack. Confirm your email address to activate your account:\n"
            f"{verification_link(user)}\n\n"
            f"The link expires in {hours} hours. If you did not sign up, you can ignore this email."
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
    )


def try_send_verification_email(user: User) -> bool:
    """Never raises: a mail outage must not break sign-up. The user can ask for a new link."""
    try:
        send_verification_email(user)
        return True
    except Exception:
        logger.exception('Could not send verification email to user %s', user.pk)
        return False


class VerifySerializer(serializers.Serializer):
    token = serializers.CharField()


class VerifyEmailView(APIView):
    """POST /api/auth/email/verify/ {token}. Safe to repeat: an already verified account just gets a success reply."""
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'email_verify'

    def post(self, request):
        serializer = VerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            payload = signing.loads(serializer.validated_data['token'], salt=SALT, max_age=settings.EMAIL_VERIFICATION_TIMEOUT)
            user = User.objects.filter(pk=payload['uid'], is_active=True).first()
            if user is None or user.email.strip().lower() != payload['email']:
                raise signing.BadSignature('stale')
        except (signing.BadSignature, KeyError, TypeError):  # SignatureExpired is a BadSignature
            raise serializers.ValidationError({'detail': INVALID_LINK})
        if user.email_verified:
            return Response({'detail': 'Your email is already verified. You can sign in.', 'already_verified': True})
        user.email_verified = True
        user.save(update_fields=['email_verified'])
        log_audit_event(request, entity='User', record_id=str(user.pk), action='UPDATE',
                        change_summary={'event': 'EMAIL_VERIFIED', 'label': user.username,
                                        'changes': {'email_verified': {'old': False, 'new': True}}})
        return Response({'detail': 'Email verified. You can now sign in.', 'already_verified': False})


class ResendSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False)
    username = serializers.CharField(required=False)

    def validate(self, attrs):
        if not attrs.get('email') and not attrs.get('username'):
            raise serializers.ValidationError({'detail': 'Give the email address or username used to sign up.'})
        return attrs


class ResendVerificationView(APIView):
    """POST /api/auth/email/resend/ {email | username}. Same reply whatever matches, so accounts cannot be probed."""
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_scope = 'email_resend'

    def post(self, request):
        serializer = ResendSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email, username = serializer.validated_data.get('email'), serializer.validated_data.get('username')
        match = Q()
        if email:
            match |= Q(email__iexact=email.strip())
        if username:
            match |= Q(username__iexact=username.strip())
        for user in User.objects.filter(match, is_active=True, is_self_registered=True, email_verified=False)[:3]:
            if not user.email:
                continue
            # Per-account cooldown stops one address being flooded from many IPs.
            if cache.add(f'verify-resend:{user.pk}', 1, RESEND_COOLDOWN_SECONDS):
                try_send_verification_email(user)
        return Response({'detail': RESEND_REPLY})
