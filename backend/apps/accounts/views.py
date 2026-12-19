"""Views for Accounts authentication & profile."""
import logging
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User
from .serializers import (
    UserSerializer,
    CustomTokenObtainPairSerializer,
    RegisterSerializer,
    PublicRegisterSerializer,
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


class UserListCreateView(generics.ListCreateAPIView):
    """GET /api/auth/users/, POST /api/auth/users/ (Admin only)"""
    queryset = User.objects.all().order_by('id')
    permission_classes = [IsAdminRole]

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return RegisterSerializer
        return UserSerializer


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
