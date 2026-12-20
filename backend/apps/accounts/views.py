"""Views for Accounts authentication & profile."""
import logging
from django.db import transaction
from django.db.models import Q
from rest_framework import filters, generics, mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from .models import User
from apps.audit.utils import log_audit_event
from .serializers import (
    AdminUserUpdateSerializer,
    active_admin_count,
    user_audit_snapshot,
    UserSerializer,
    CustomTokenObtainPairSerializer,
    RegisterSerializer,
    PublicRegisterSerializer,
    RegisterSerializer,
)
from .permissions import IsAdminRole

logger = logging.getLogger(__name__)


class CustomTokenObtainPairView(TokenObtainPairView):
    """POST /api/auth/login/ - returns access, refresh tokens and user info."""
    serializer_class = CustomTokenObtainPairSerializer
    throttle_scope = 'login'


class LogoutView(APIView):
    """POST /api/auth/logout/ - blacklists or invalidates refresh token."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return Response({"detail": "Refresh token is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
            return Response({"detail": "Successfully logged out."}, status=status.HTTP_200_OK)
        except TokenError as exc:
            logger.warning("Logout token error for user %s: %s", request.user.username, exc)
            return Response({"detail": "Invalid or expired refresh token."}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            logger.exception("Unexpected error during logout for user %s", request.user.username)
            return Response({"detail": "Failed to process logout."}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class CurrentUserView(APIView):
    """GET /api/auth/me/ - returns authenticated user details."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data)


def revoke_all_tokens(user) -> int:
    """Blacklist every outstanding refresh token of ``user`` so existing sessions end."""
    count = 0
    for token in OutstandingToken.objects.filter(user=user):
        _, created = BlacklistedToken.objects.get_or_create(token=token)
        count += int(created)
    return count


class UserViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.RetrieveModelMixin,
                  mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """
    Admin-only user management at /api/auth/users/.

    list / create / retrieve / update (PATCH). Accounts are never deleted: use the
    ``deactivate`` and ``activate`` actions. Every change is written to the audit log.
    Filters: ``?role=``, ``?is_active=true|false``, ``?search=`` (username, name, email).
    """
    queryset = User.objects.all().order_by('id')
    permission_classes = [IsAdminRole]
    filter_backends = [filters.SearchFilter]
    search_fields = ['username', 'email', 'first_name', 'last_name']

    def get_serializer_class(self):
        if self.action == 'create':
            return RegisterSerializer
        if self.action in ('update', 'partial_update', 'retrieve'):
            return AdminUserUpdateSerializer
        return UserSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        role = self.request.query_params.get('role')
        if role:
            qs = qs.filter(role=role.upper())
        active = self.request.query_params.get('is_active')
        if active is not None:
            if active.lower() not in ('true', 'false', '1', '0'):
                raise ValidationError({'is_active': "Use true or false."})
            qs = qs.filter(is_active=active.lower() in ('true', '1'))
        return qs

    def perform_create(self, serializer):
        user = serializer.save()
        log_audit_event(self.request, entity='User', record_id=str(user.pk), action='CREATE',
                        change_summary={'event': 'USER_CREATED', 'label': user.username,
                                        'snapshot': user_audit_snapshot(user)})

    def perform_update(self, serializer):
        user = serializer.instance
        before = user_audit_snapshot(user)
        with transaction.atomic():
            user = serializer.save()
            after = user_audit_snapshot(user)
            changes = {k: {'old': before[k], 'new': after[k]} for k in after if before[k] != after[k]}
            if changes:
                event = 'ROLE_CHANGED' if 'role' in changes else 'USER_UPDATED'
                if 'is_active' in changes:
                    revoked = revoke_all_tokens(user) if not user.is_active else 0
                    event = 'USER_DEACTIVATED' if not user.is_active else 'USER_ACTIVATED'
                    changes_extra = {'sessions_revoked': revoked}
                else:
                    changes_extra = {}
                if 'role' in changes:
                    revoke_all_tokens(user)  # force a fresh login so the new role takes effect everywhere
                log_audit_event(self.request, entity='User', record_id=str(user.pk), action='UPDATE',
                                change_summary={'event': event, 'label': user.username, 'changes': changes, **changes_extra})

    def _set_active(self, request, pk, active):
        user = self.get_object()
        serializer = AdminUserUpdateSerializer(user, data={'is_active': active}, partial=True,
                                               context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        if user.is_active == active:
            raise ValidationError({'detail': 'The account is already ' + ('active.' if active else 'deactivated.')})
        self.perform_update(serializer)
        return Response(AdminUserUpdateSerializer(user).data)

    @action(detail=True, methods=['post'])
    def deactivate(self, request, pk=None):
        """Disable the account and end all its sessions."""
        return self._set_active(request, pk, False)

    @action(detail=True, methods=['post'])
    def activate(self, request, pk=None):
        return self._set_active(request, pk, True)


class RegisterRateThrottle(AnonRateThrottle):
    """Max 10 sign-ups per hour per IP."""
    scope = 'register'
    THROTTLE_RATES = {'register': '10/hour'}


class PublicRegisterView(generics.CreateAPIView):
    """POST /api/auth/register/ - open sign-up for Viewer and Buyer accounts."""
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    serializer_class = PublicRegisterSerializer
    throttle_classes = [RegisterRateThrottle]
