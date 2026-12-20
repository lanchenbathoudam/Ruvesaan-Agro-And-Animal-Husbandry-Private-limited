"""Role-based permission classes for DairyTrack."""
from rest_framework import permissions

def _is_farm_staff(user) -> bool:
    """Authenticated, NOT a public self-registered account and NOT a Buyer (buyers only see their own data)."""
    return bool(
        user
        and user.is_authenticated
        and not getattr(user, 'is_self_registered', False)
        and getattr(user, 'role', None) != 'BUYER'
    )


class IsFarmStaff(permissions.BasePermission):
    """Internal farm data: any signed-in account except public self-registered ones."""
    def has_permission(self, request, view):
        return _is_farm_staff(request.user)


class IsAdminRole(permissions.BasePermission):
    """Allows access only to users with role=ADMIN or is_superuser."""
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        return request.user.role == 'ADMIN' or request.user.is_superuser


class IsRecorderOrAdmin(permissions.BasePermission):
    """
    Allows read permissions to any authenticated user,
    but write permissions only to RECORDER or ADMIN.
    """
    def has_permission(self, request, view):
        if not _is_farm_staff(request.user):
            return False
        if request.method in permissions.SAFE_METHODS:
            return True
        return request.user.role in ['ADMIN', 'RECORDER'] or request.user.is_superuser


class IsReadOnlyOrRecorderAdmin(permissions.BasePermission):
    """
    Authenticated VIEWER can read; RECORDER and ADMIN can write.
    """
    def has_permission(self, request, view):
        if not _is_farm_staff(request.user):
            return False
        if request.method in permissions.SAFE_METHODS:
            return True
        return request.user.role in ['ADMIN', 'RECORDER'] or request.user.is_superuser
