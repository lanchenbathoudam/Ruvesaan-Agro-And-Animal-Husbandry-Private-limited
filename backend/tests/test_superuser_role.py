"""Superusers are always Farm Administrators; ordinary users keep the default role."""
from django.core.management import call_command
from django.test import TestCase

from apps.accounts.models import User


class SuperuserRoleTests(TestCase):
    def test_create_superuser_gets_admin_role(self):
        user = User.objects.create_superuser('boss', 'boss@example.com', 'Str0ng!Pass-2026')
        self.assertEqual(user.role, User.Role.ADMIN)
        self.assertTrue(user.is_staff and user.is_superuser)

    def test_createsuperuser_command_gets_admin_role(self):
        call_command('createsuperuser', interactive=False, username='cmdboss', email='c@example.com')
        self.assertEqual(User.objects.get(username='cmdboss').role, User.Role.ADMIN)

    def test_regular_user_role_is_unchanged(self):
        user = User.objects.create_user('milker', password='Str0ng!Pass-2026')
        self.assertEqual(user.role, User.Role.RECORDER)
