"""Send daily email alerts listing active cows missing milk records."""
from datetime import date

from django.conf import settings
from django.core.mail import send_mail
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import User
from apps.cows.models import Cow
from apps.production.models import MilkRecord


class Command(BaseCommand):
    help = "Email active administrators a list of active cows with no milk record for a date/session."

    def add_arguments(self, parser):
        parser.add_argument(
            "--date",
            type=str,
            default=None,
            help="Target date in YYYY-MM-DD (defaults to today's local IST date).",
        )
        parser.add_argument(
            "--session",
            choices=["MORNING", "EVENING", "BOTH"],
            default="BOTH",
            help="Which milking session(s) to check.",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Print the alert message instead of sending email.",
        )

    def handle(self, *args, **options):
        target_date = date.fromisoformat(options["date"]) if options["date"] else timezone.localdate()
        sessions = ["MORNING", "EVENING"] if options["session"] == "BOTH" else [options["session"]]

        active_cows = list(Cow.objects.filter(status=Cow.Status.ACTIVE).order_by("cow_code"))
        lines = []
        for sess in sessions:
            recorded_ids = set(
                MilkRecord.objects.filter(
                    production_date=target_date,
                    session=sess,
                ).values_list("cow_id", flat=True)
            )
            missing = [c for c in active_cows if c.id not in recorded_ids]
            if missing:
                names = ", ".join(f"{c.cow_code} ({c.display_name})" for c in missing)
                lines.append(f"{sess}: {len(missing)} missing — {names}")

        if not lines:
            self.stdout.write(self.style.SUCCESS(f"No missing entries for {target_date}."))
            return

        subject = f"[DairyTrack] Missing milk entries for {target_date}"
        body = (
            f"The following active cows have no milk record on {target_date}:\n\n"
            + "\n".join(lines)
            + "\n\nPlease log these entries in DairyTrack."
        )

        if options["dry_run"]:
            self.stdout.write(f"{subject}\n\n{body}")
            return

        recipients = list(
            User.objects.filter(
                role=User.Role.ADMIN,
                is_active=True,
            ).exclude(email="").values_list("email", flat=True)
        )
        if not recipients:
            self.stdout.write(self.style.WARNING("No active admin email addresses configured; alert skipped."))
            return

        send_mail(
            subject=subject,
            message=body,
            from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@dairytrack.local"),
            recipient_list=recipients,
            fail_silently=False,
        )
        self.stdout.write(self.style.SUCCESS(f"Sent missing-entry alert for {target_date} to {len(recipients)} admin(s)."))
