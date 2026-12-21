from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from .email_verification import ResendVerificationView, VerifyEmailView
from .password import PasswordChangeView, PasswordResetConfirmView, PasswordResetRequestView
from .views import CustomTokenObtainPairView, LogoutView, CurrentUserView, UserViewSet, PublicRegisterView

router = DefaultRouter()
router.register(r'users', UserViewSet, basename='user')

urlpatterns = [
    path('register/', PublicRegisterView.as_view(), name='auth_register'),
    path('login/', CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('logout/', LogoutView.as_view(), name='auth_logout'),
    path('me/', CurrentUserView.as_view(), name='auth_me'),
    path('email/verify/', VerifyEmailView.as_view(), name='auth_email_verify'),
    path('email/resend/', ResendVerificationView.as_view(), name='auth_email_resend'),
    path('password/change/', PasswordChangeView.as_view(), name='auth_password_change'),
    path('password/reset/', PasswordResetRequestView.as_view(), name='auth_password_reset'),
    path('password/reset/confirm/', PasswordResetConfirmView.as_view(), name='auth_password_reset_confirm'),
    path('', include(router.urls)),
]
