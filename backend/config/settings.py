"""Django configuration for DairyTrack backend."""
from datetime import timedelta
import os
from pathlib import Path
import dj_database_url
from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent

load_dotenv(BASE_DIR / '.env')


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in ('1', 'true', 'yes', 'on')


def _env_list(name: str, default: list[str] | None = None) -> list[str]:
    raw = os.getenv(name)
    if raw is None:
        return list(default) if default is not None else []
    return [item.strip() for item in raw.split(',') if item.strip()]


DEBUG = _env_bool('DJANGO_DEBUG', False)

SECRET_KEY = os.getenv('DJANGO_SECRET_KEY', '').strip()
if not SECRET_KEY:
    raise ImproperlyConfigured('DJANGO_SECRET_KEY environment variable is required.')

ALLOWED_HOSTS = _env_list(
    'DJANGO_ALLOWED_HOSTS',
    ['localhost', '127.0.0.1', 'testserver'] if DEBUG else [],
)

ADMIN_URL_PATH = os.getenv('DJANGO_ADMIN_URL', 'ops-portal/').strip().lstrip('/') or 'ops-portal/'
if not ADMIN_URL_PATH.endswith('/'):
    ADMIN_URL_PATH += '/'

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Third party
    'rest_framework',
    'rest_framework_simplejwt',
    'rest_framework_simplejwt.token_blacklist',
    'django_filters',
    'corsheaders',
    'axes',
    'django_otp',
    'django_otp.plugins.otp_totp',
    'django_otp.plugins.otp_static',

    # DairyTrack Modular Domain Apps
    'apps.accounts',
    'apps.cows',
    'apps.production',
    'apps.supply',
    'apps.finance',
    'apps.store',
    'apps.analytics',
    'apps.reports',
    'apps.audit',
    'apps.assistant',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django_otp.middleware.OTPMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'axes.middleware.AxesMiddleware',
]

AUTHENTICATION_BACKENDS = [
    'axes.backends.AxesStandaloneBackend',
    'django.contrib.auth.backends.ModelBackend',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

# PostgreSQL when DATABASE_URL is set; SQLite for local development otherwise.
_DATABASE_URL = os.getenv('DATABASE_URL', '').strip()
if _DATABASE_URL:
    DATABASES = {
        'default': dj_database_url.parse(
            _DATABASE_URL, conn_max_age=600, conn_health_checks=True
        )
    }
else:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / 'db.sqlite3',
        }
    }

AUTH_USER_MODEL = 'accounts.User'

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'en-us'
# Farm operates in India: "today" must roll over at local midnight, not 05:30 IST.
TIME_ZONE = os.getenv('DJANGO_TIME_ZONE', 'Asia/Kolkata')
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
BACKUP_STATUS_FILE = os.getenv('BACKUP_STATUS_FILE', str(BASE_DIR / 'status' / 'last_backup.txt'))
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

CORS_ALLOWED_ORIGINS = _env_list(
    'CORS_ALLOWED_ORIGINS',
    ['http://localhost:5173', 'http://127.0.0.1:5173'] if DEBUG else [],
)
CSRF_TRUSTED_ORIGINS = _env_list(
    'CSRF_TRUSTED_ORIGINS',
    ['http://localhost:5173', 'http://127.0.0.1:5173'] if DEBUG else [],
)

REST_FRAMEWORK = {
    # Trusted reverse proxies in front of Django. 0 ignores X-Forwarded-For, which clients can fake.
    'NUM_PROXIES': int(os.getenv('DRF_NUM_PROXIES', '0')),
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'apps.accounts.cookies.CookieJWTAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
        'rest_framework.throttling.ScopedRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'anon': os.getenv('DRF_THROTTLE_ANON', '20/min'),
        'user': os.getenv('DRF_THROTTLE_USER', '300/min'),
        'login': os.getenv('DRF_THROTTLE_LOGIN', '5/min'),
        'login_ip': os.getenv('DRF_THROTTLE_LOGIN_IP', '30/min'),
        'password_reset': os.getenv('DRF_THROTTLE_PASSWORD_RESET', '5/hour'),
        'password_reset_confirm': os.getenv('DRF_THROTTLE_PASSWORD_RESET_CONFIRM', '10/hour'),
        'password_change': os.getenv('DRF_THROTTLE_PASSWORD_CHANGE', '10/hour'),
        'email_verify': os.getenv('DRF_THROTTLE_EMAIL_VERIFY', '30/hour'),
        'email_resend': os.getenv('DRF_THROTTLE_EMAIL_RESEND', '5/hour'),
        'assistant': os.getenv('DRF_THROTTLE_ASSISTANT', '20/min'),
    },
    'DEFAULT_FILTER_BACKENDS': (
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ),
    'DEFAULT_PAGINATION_CLASS': 'config.pagination.StandardResultsSetPagination',
    'PAGE_SIZE': 25,
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=int(os.getenv('JWT_ACCESS_MINUTES', '15'))),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'AUTH_HEADER_TYPES': ('Bearer',),
}

# Auth cookies are HTTPS-only outside local development.
AUTH_COOKIE_SECURE = not DEBUG

AXES_ENABLED = _env_bool('AXES_ENABLED', True)
AXES_FAILURE_LIMIT = int(os.getenv('AXES_FAILURE_LIMIT', '5'))
AXES_COOLOFF_TIME = timedelta(minutes=int(os.getenv('AXES_COOLOFF_MINUTES', '15')))
AXES_LOCKOUT_PARAMETERS = [['username', 'ip_address']]
AXES_RESET_ON_SUCCESS = True
AXES_HTTP_RESPONSE_CODE = 429
AXES_COOLOFF_MESSAGE = 'Too many failed login attempts. Account temporarily locked.'

if not DEBUG:
    SECURE_REDIRECT_EXEMPT = [r'^health/$']
    SECURE_SSL_REDIRECT = _env_bool('DJANGO_SECURE_SSL_REDIRECT', True)
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = int(os.getenv('DJANGO_SECURE_HSTS_SECONDS', '3600'))
    SECURE_HSTS_INCLUDE_SUBDOMAINS = _env_bool('DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS', True)
    SECURE_HSTS_PRELOAD = _env_bool('DJANGO_SECURE_HSTS_PRELOAD', True)
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = 'DENY'
    SECURE_REFERRER_POLICY = 'strict-origin-when-cross-origin'

# Configurable Milk Production Validation Limits (Litres per cow per session)
DAIRYTRACK_MAX_SESSION_LITRES = os.getenv('DAIRYTRACK_MAX_SESSION_LITRES', '45.00')
DAIRYTRACK_WARNING_SESSION_LITRES = os.getenv('DAIRYTRACK_WARNING_SESSION_LITRES', '20.00')
# Largest single payment accepted (rupees); guards against typing mistakes.
DAIRYTRACK_MAX_PAYMENT_AMOUNT = os.getenv('DAIRYTRACK_MAX_PAYMENT_AMOUNT', '5000000.00')

# Daily cap on tokens sent to and received from paid AI providers, all users together. 0 blocks paid calls.
ASSISTANT_DAILY_TOKEN_LIMIT = int(os.getenv('ASSISTANT_DAILY_TOKEN_LIMIT', '500000'))

# Logs go to stdout; Docker handles rotation (see docker-compose.yml).
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'json': {'()': 'config.logfmt.JsonFormatter'},
        'plain': {'format': '%(levelname)s %(name)s: %(message)s'},
    },
    'handlers': {'console': {
        'class': 'logging.StreamHandler',
        'formatter': 'plain' if DEBUG else 'json',
    }},
    'root': {'handlers': ['console'], 'level': 'INFO'},
}

SENTRY_DSN = os.getenv('SENTRY_DSN', '').strip()
if SENTRY_DSN:
    import sentry_sdk
    sentry_sdk.init(dsn=SENTRY_DSN, send_default_pii=False)

# Behind a trusted proxy, lock out by the real client address, not the proxy's.
if REST_FRAMEWORK['NUM_PROXIES']:
    def AXES_CLIENT_IP_CALLABLE(request):
        chain = request.META.get('HTTP_X_FORWARDED_FOR', '').split(',')
        hops = REST_FRAMEWORK['NUM_PROXIES']
        if len(chain) >= hops and chain[-hops].strip():
            return chain[-hops].strip()
        return request.META.get('REMOTE_ADDR')

# --- Email (password reset, later email verification) ---------------------------------------
# Development (DJANGO_DEBUG=True) prints emails to the console. Production defaults to SMTP.
EMAIL_BACKEND = os.getenv(
    'DJANGO_EMAIL_BACKEND',
    'django.core.mail.backends.console.EmailBackend' if DEBUG else 'django.core.mail.backends.smtp.EmailBackend',
)
EMAIL_HOST = os.getenv('EMAIL_HOST', 'localhost')
EMAIL_PORT = int(os.getenv('EMAIL_PORT', '587'))
EMAIL_HOST_USER = os.getenv('EMAIL_HOST_USER', '')
EMAIL_HOST_PASSWORD = os.getenv('EMAIL_HOST_PASSWORD', '')
EMAIL_USE_TLS = _env_bool('EMAIL_USE_TLS', True)
EMAIL_USE_SSL = _env_bool('EMAIL_USE_SSL', False)
EMAIL_TIMEOUT = int(os.getenv('EMAIL_TIMEOUT', '10'))
DEFAULT_FROM_EMAIL = os.getenv('DEFAULT_FROM_EMAIL', 'DairyTrack <no-reply@localhost>')
# Base URL of the web app, used to build links inside emails.
FRONTEND_URL = os.getenv('FRONTEND_URL', 'http://localhost:5173').strip().rstrip('/')
# How long a password-reset link stays valid.
PASSWORD_RESET_TIMEOUT = int(os.getenv('PASSWORD_RESET_MINUTES', '60')) * 60
# How long an email-verification link stays valid.
EMAIL_VERIFICATION_TIMEOUT = int(os.getenv('EMAIL_VERIFICATION_HOURS', '48')) * 3600
