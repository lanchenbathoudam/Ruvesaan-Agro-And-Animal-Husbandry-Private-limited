from datetime import timedelta
from django.conf import settings
from django.db import models
from django.utils import timezone

class Cow(models.Model):
    class Status(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active Milking'
        DRY = 'DRY', 'Dry Period'
        SICK = 'SICK', 'Sick / Vet Quarantine'
        INACTIVE = 'INACTIVE', 'Inactive / Sold'

    cow_code = models.CharField(
        max_length=32,
        unique=True,
        db_index=True,
        help_text="Permanent identification ear tag code (e.g. COW-001)",
    )
    display_name = models.CharField(
        max_length=100,
        help_text="Familiar barn name (e.g. Lakshmi, Gauri)",
    )
    breed = models.CharField(
        max_length=100,
        blank=True,
        default='Mixed',
        help_text="Breed specification (e.g. Holstein Friesian Cross, Jersey Cross, Sahiwal)",
    )
    joined_on = models.DateField(
        default=timezone.localdate,
        help_text="Date acquired or born on farm",
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE,
        db_index=True,
        help_text="Current milking and health status",
    )
    notes = models.TextField(
        blank=True,
        default='',
        help_text="Behavioral, lactation, or medical notes",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['cow_code']
        verbose_name = 'Cow'
        verbose_name_plural = 'Cows'

    def __str__(self):
        return f"{self.cow_code} - {self.display_name} ({self.get_status_display()})"


class HealthEvent(models.Model):
    class EventType(models.TextChoices):
        VACCINATION = 'VACCINATION', 'Vaccination'
        TREATMENT = 'TREATMENT', 'Treatment'
        VET_VISIT = 'VET_VISIT', 'Vet Visit'
        CHECKUP = 'CHECKUP', 'Routine Checkup'

    cow = models.ForeignKey(Cow, on_delete=models.CASCADE, related_name='health_events')
    event_type = models.CharField(max_length=20, choices=EventType.choices, db_index=True)
    event_date = models.DateField(default=timezone.localdate, db_index=True)
    title = models.CharField(max_length=150)
    medication = models.CharField(max_length=150, blank=True, default='')
    withdrawal_until = models.DateField(
        null=True,
        blank=True,
        help_text="If set, milk from this cow should not enter wholesale supply until after this date.",
    )
    notes = models.TextField(blank=True, default='')
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='recorded_health_events',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-event_date', '-created_at']
        verbose_name = 'Health Event'
        verbose_name_plural = 'Health Events'

    def __str__(self):
        return f"{self.cow.cow_code} [{self.event_type}] {self.title} ({self.event_date})"


class BreedingEvent(models.Model):
    class Status(models.TextChoices):
        BRED = 'BRED', 'Bred / Inseminated'
        CONFIRMED = 'CONFIRMED', 'Pregnancy Confirmed'
        CALVED = 'CALVED', 'Calved'
        FAILED = 'FAILED', 'Did Not Conceive'

    cow = models.ForeignKey(Cow, on_delete=models.CASCADE, related_name='breeding_events')
    service_date = models.DateField(db_index=True)
    sire = models.CharField(max_length=100, blank=True, default='')
    expected_calving_date = models.DateField(
        blank=True,
        null=True,
        help_text="Defaults to service_date + 283 days (average bovine gestation).",
    )
    dry_off_date = models.DateField(
        blank=True,
        null=True,
        help_text="Defaults to expected_calving_date - 60 days.",
    )
    actual_calving_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.BRED, db_index=True)
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-service_date', '-created_at']
        verbose_name = 'Breeding Event'
        verbose_name_plural = 'Breeding Events'

    def save(self, *args, **kwargs):
        if self.service_date and not self.expected_calving_date:
            self.expected_calving_date = self.service_date + timedelta(days=283)
        if self.expected_calving_date and not self.dry_off_date:
            self.dry_off_date = self.expected_calving_date - timedelta(days=60)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.cow.cow_code} [{self.status}] served {self.service_date}"
