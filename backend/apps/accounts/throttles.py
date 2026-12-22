"""Login throttles. Farm staff share one Wi-Fi address, so the tight limit is per account."""
import hashlib

from rest_framework.throttling import SimpleRateThrottle


class LoginAccountThrottle(SimpleRateThrottle):
    """Attempts on one username from one address."""
    scope = 'login'

    def get_cache_key(self, request, view):
        data = request.data
        username = str(data.get('username', '')) if hasattr(data, 'get') else ''
        ident = f'{self.get_ident(request)}|{username.strip().lower()}'
        return self.cache_format % {'scope': self.scope, 'ident': hashlib.sha256(ident.encode()).hexdigest()}


class LoginIPThrottle(SimpleRateThrottle):
    """All attempts from one address: stops one machine trying many usernames."""
    scope = 'login_ip'

    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}
