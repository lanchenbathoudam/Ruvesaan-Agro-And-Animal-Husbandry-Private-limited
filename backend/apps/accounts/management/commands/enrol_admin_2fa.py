"""Enrol a staff account in two-factor login for the Django admin."""
from base64 import b32encode

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django_otp.plugins.otp_static.models import StaticDevice, StaticToken
from django_otp.plugins.otp_totp.models import TOTPDevice

from apps.accounts.models import User

RECOVERY_CODES = 10


class Command(BaseCommand):
    help = 'Create an authenticator-app device and one-time recovery codes for a staff user.'

    def add_arguments(self, parser):
        parser.add_argument('username')
        parser.add_argument('--reset', action='store_true', help='Replace existing devices and recovery codes.')

    @transaction.atomic
    def handle(self, *args, username, reset, **options):
        user = User.objects.filter(username=username).first()
        if not user:
            raise CommandError(f"No user named '{username}'.")
        if not (user.is_staff and user.is_active):
            raise CommandError('Only active staff accounts can use the admin.')
        existing = [TOTPDevice.objects.filter(user=user), StaticDevice.objects.filter(user=user)]
        if any(qs.exists() for qs in existing):
            if not reset:
                raise CommandError('Already enrolled. Use --reset to replace the device and recovery codes.')
            for qs in existing:
                qs.delete()

        totp = TOTPDevice.objects.create(user=user, name='authenticator')
        static = StaticDevice.objects.create(user=user, name='recovery codes')
        codes = [StaticToken.random_token() for _ in range(RECOVERY_CODES)]
        StaticToken.objects.bulk_create(StaticToken(device=static, token=c) for c in codes)

        self.stdout.write('Add this account to an authenticator app (shown once, keep it private):')
        self.stdout.write(f'  Setup key: {b32encode(totp.bin_key).decode()}')
        self.stdout.write(f'  URL: {totp.config_url}')
        self.stdout.write('Recovery codes (each works once, store them offline):')
        for code in codes:
            self.stdout.write(f'  {code}')
