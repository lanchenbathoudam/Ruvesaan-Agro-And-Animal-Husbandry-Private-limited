from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User

@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (
        ('DairyTrack Role', {'fields': ('role', 'is_self_registered', 'terms_accepted_at', 'terms_version')}),
    )
    list_display = ['username', 'email', 'role', 'is_staff', 'is_active']
    list_filter = ['role', 'is_self_registered', 'is_staff', 'is_active']
