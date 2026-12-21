from django.contrib.auth.models import AbstractUser
from django.db import models

class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = 'ADMIN', 'Farm Administrator'
        RECORDER = 'RECORDER', 'Milking Recorder'
        VIEWER = 'VIEWER', 'Read-Only Viewer'
        BUYER = 'BUYER', 'Buyer'

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.RECORDER,
        help_text="Determines authorization tier in DairyTrack",
    )

    # Public sign-up bookkeeping. Self-registered accounts never touch internal farm data.
    is_self_registered = models.BooleanField(default=False)
    terms_accepted_at = models.DateTimeField(null=True, blank=True)
    terms_version = models.CharField(max_length=20, blank=True, default='')
    # Self-registered accounts cannot sign in until the email address is confirmed.
    email_verified = models.BooleanField(default=False)

    def save(self, *args, **kwargs):
        # A newly created superuser (createsuperuser or the Django admin) is always a Farm Administrator.
        if self._state.adding and self.is_superuser:
            self.role = self.Role.ADMIN
        super().save(*args, **kwargs)

    def is_admin(self) -> bool:
        return self.role == self.Role.ADMIN or self.is_superuser

    def is_recorder(self) -> bool:
        return self.role in [self.Role.ADMIN, self.Role.RECORDER] or self.is_superuser

    def __str__(self):
        return f"{self.username} ({self.get_role_display()})"
