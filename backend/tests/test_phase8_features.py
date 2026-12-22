"""Tests for Phase 8 features: alerts, health, breeding, feed inventory, milk quality."""
from datetime import timedelta
from decimal import Decimal
from io import StringIO

from django.core import mail
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.cows.models import Cow, HealthEvent, BreedingEvent
from apps.finance.models import FarmExpense, FeedItem
from apps.production.models import MilkRecord
from apps.supply.models import Buyer, MilkRate


class Phase8FeaturesTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="p8admin",
            email="admin@dairytrack.test",
            password="Str0ng!Password-2026",
            role=User.Role.ADMIN,
        )
        self.cow1 = Cow.objects.create(cow_code="P8-001", display_name="Gauri", status=Cow.Status.ACTIVE)
        self.cow2 = Cow.objects.create(cow_code="P8-002", display_name="Lakshmi", status=Cow.Status.ACTIVE)
        self.buyer = Buyer.objects.create(name="P8 Dairy")
        self.rate = MilkRate.objects.create(
            rate_per_litre=Decimal("45.00"),
            effective_from=timezone.localdate() - timedelta(days=30),
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

    def test_8_2_missing_entry_alert_emails_admin(self):
        today = timezone.localdate()
        MilkRecord.objects.create(
            cow=self.cow1,
            production_date=today,
            session="MORNING",
            quantity_litres=Decimal("10.00"),
            entered_by=self.admin,
        )
        out = StringIO()
        call_command("send_missing_entry_alerts", date=today.isoformat(), session="MORNING", stdout=out)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("P8-002", mail.outbox[0].body)
        self.assertNotIn("P8-001", mail.outbox[0].body)
        self.assertEqual(mail.outbox[0].to, ["admin@dairytrack.test"])

    def test_8_3_health_event_and_active_withdrawal(self):
        today = timezone.localdate()
        res = self.client.post("/api/cows/health-events/", {
            "cow": self.cow1.id,
            "event_type": HealthEvent.EventType.TREATMENT,
            "event_date": today.isoformat(),
            "title": "Mastitis antibiotic",
            "medication": "Amoxicillin",
            "withdrawal_until": (today + timedelta(days=5)).isoformat(),
        }, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertTrue(res.data["in_withdrawal"])

        active = self.client.get("/api/cows/health-events/withdrawal_active/")
        self.assertEqual(active.status_code, 200)
        self.assertEqual(len(active.data), 1)
        self.assertEqual(active.data[0]["cow_code"], "P8-001")

    def test_8_3_rejects_withdrawal_before_event_date(self):
        today = timezone.localdate()
        res = self.client.post("/api/cows/health-events/", {
            "cow": self.cow1.id,
            "event_type": HealthEvent.EventType.TREATMENT,
            "event_date": today.isoformat(),
            "title": "Bad dates",
            "withdrawal_until": (today - timedelta(days=1)).isoformat(),
        }, format="json")
        self.assertEqual(res.status_code, 400)

    def test_8_4_breeding_defaults_and_reminders(self):
        today = timezone.localdate()
        service_date = today - timedelta(days=250)
        res = self.client.post("/api/cows/breeding-events/", {
            "cow": self.cow2.id,
            "service_date": service_date.isoformat(),
            "sire": "HF-Bull-7",
            "status": BreedingEvent.Status.CONFIRMED,
        }, format="json")
        self.assertEqual(res.status_code, 201)
        expected_calving = service_date + timedelta(days=283)
        self.assertEqual(res.data["expected_calving_date"], expected_calving.isoformat())
        self.assertEqual(res.data["dry_off_date"], (expected_calving - timedelta(days=60)).isoformat())

        reminders = self.client.get("/api/cows/breeding-events/reminders/")
        self.assertEqual(reminders.status_code, 200)
        self.assertEqual(len(reminders.data["upcoming_calving"]), 1)

    def test_8_5_feed_inventory_and_cost_per_litre(self):
        FeedItem.objects.create(
            name="Silage",
            unit="kg",
            stock_quantity=Decimal("100.00"),
            reorder_level=Decimal("150.00"),
            unit_cost=Decimal("5.00"),
        )
        MilkRecord.objects.create(
            cow=self.cow1,
            production_date=timezone.localdate(),
            session="MORNING",
            quantity_litres=Decimal("20.00"),
            entered_by=self.admin,
        )
        FarmExpense.objects.create(
            expense_date=timezone.localdate(),
            category=FarmExpense.Category.FEED,
            amount=Decimal("400.00"),
            description="Cattle feed",
            entered_by=self.admin,
        )
        res = self.client.get("/api/finance/feed-items/cost_summary/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["inventory_value"], "500.00")
        self.assertEqual(res.data["low_stock_count"], 1)
        self.assertEqual(res.data["feed_cost_per_litre"], "20.00")

    def test_8_6_supply_milk_quality_fields_and_validation(self):
        today = timezone.localdate().isoformat()
        bad = self.client.post("/api/supply/records/", {
            "buyer": self.buyer.id,
            "supply_date": today,
            "session": "MORNING",
            "quantity_litres": "50.00",
            "fat_percent": "25.00",
        }, format="json")
        self.assertEqual(bad.status_code, 400)

        ok = self.client.post("/api/supply/records/", {
            "buyer": self.buyer.id,
            "supply_date": today,
            "session": "MORNING",
            "quantity_litres": "50.00",
            "fat_percent": "4.20",
            "snf_percent": "8.50",
        }, format="json")
        self.assertEqual(ok.status_code, 201)
        self.assertEqual(ok.data["fat_percent"], "4.20")
        self.assertEqual(ok.data["snf_percent"], "8.50")
