"""JWT kept in HttpOnly cookies, so page JavaScript can never read a token."""
from django.conf import settings
from rest_framework import exceptions
from rest_framework.authentication import CSRFCheck
from rest_framework_simplejwt.authentication import JWTAuthentication

ACCESS_COOKIE = 'dairytrack_access'
REFRESH_COOKIE = 'dairytrack_refresh'
ACCESS_PATH = '/api/'
REFRESH_PATH = '/api/auth/'  # only the auth endpoints ever receive the refresh token


def enforce_csrf(request):
    """Browsers send cookies automatically, so unsafe requests must also carry the CSRF header."""
    check = CSRFCheck(lambda req: None)
    check.process_request(request)
    reason = check.process_view(request, None, (), {})
    if reason:
        raise exceptions.PermissionDenied(f'CSRF Failed: {reason}')


class CookieJWTAuthentication(JWTAuthentication):
    """Accepts an ``Authorization: Bearer`` header (scripts) or the access cookie (web app)."""

    def authenticate(self, request):
        if self.get_header(request) is not None:
            return super().authenticate(request)
        raw = request.COOKIES.get(ACCESS_COOKIE)
        if not raw:
            return None
        token = self.get_validated_token(raw)
        user = self.get_user(token)
        enforce_csrf(request)
        return user, token


def set_auth_cookies(response, access, refresh=None):
    pairs = [(ACCESS_COOKIE, access, ACCESS_PATH, 'ACCESS_TOKEN_LIFETIME')]
    if refresh:
        pairs.append((REFRESH_COOKIE, refresh, REFRESH_PATH, 'REFRESH_TOKEN_LIFETIME'))
    for name, value, path, lifetime in pairs:
        response.set_cookie(
            name, value, path=path, httponly=True, samesite='Lax',
            secure=settings.AUTH_COOKIE_SECURE,
            max_age=int(settings.SIMPLE_JWT[lifetime].total_seconds()),
        )


def clear_auth_cookies(response):
    response.delete_cookie(ACCESS_COOKIE, path=ACCESS_PATH, samesite='Lax')
    response.delete_cookie(REFRESH_COOKIE, path=REFRESH_PATH, samesite='Lax')
