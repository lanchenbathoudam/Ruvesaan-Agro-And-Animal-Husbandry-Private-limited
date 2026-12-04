"""Editing the buyer, the contract rate and dispatch rows."""
from decimal import Decimal
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.supply.models import Buyer, MilkRate, SupplyRecord


class SupplyEditTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username='adm', password='Password123!', role='ADMIN')
        self.recorder = User.objects.create_user(username='rec', password='Password123!', role='RECORDER')
        self.buyer = Buyer.objects.create(name='Apex Dairy')
        self.rate = MilkRate.objects.create(rate_per_litre=Decimal('42.50'), effective_from='2026-01-01')
        self.client = APIClient()
        self.client.force_authenticate(self.admin)
        r = self.client.post('/api/supply/records/', {
            'buyer': self.buyer.id, 'supply_date': '2026-12-04', 'session': 'MORNING',
            'quantity_litres': '100.00', 'notes': 'first',
        }, format='json')
        self.assertEqual(r.status_code, 201)
        self.rec_id = r.data['id']

    def test_edit_buyer_details(self):
        r = self.client.patch('/api/supply/buyers/%d/' % self.buyer.id,
                              {'name': 'Apex Dairy Union', 'phone': '+91 90000 11111', 'address': 'Anand'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.buyer.refresh_from_db()
        self.assertEqual(self.buyer.name, 'Apex Dairy Union')
        self.assertEqual(self.buyer.phone, '+91 90000 11111')

    def test_edit_dispatch_recalculates_total_at_frozen_rate(self):
        self.rate.rate_per_litre = Decimal('50.00')
        self.rate.save()
        r = self.client.patch('/api/supply/records/%d/' % self.rec_id,
                              {'quantity_litres': '120.00', 'notes': 'corrected', 'session': 'EVENING'}, format='json')
        self.assertEqual(r.status_code, 200)
        rec = SupplyRecord.objects.get(pk=self.rec_id)
        self.assertEqual(rec.quantity_litres, Decimal('120.00'))
        self.assertEqual(rec.rate_per_litre_applied, Decimal('42.50'))
        self.assertEqual(rec.total_amount, Decimal('5100.00'))
        self.assertEqual(rec.session, 'EVENING')
        self.assertEqual(rec.notes, 'corrected')

    def test_admin_edits_rate_recorder_cannot(self):
        r = self.client.patch('/api/supply/rates/%d/' % self.rate.id,
                              {'rate_per_litre': '44.00', 'notes': 'new season'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.rate.refresh_from_db()
        self.assertEqual(self.rate.rate_per_litre, Decimal('44.00'))
        self.client.force_authenticate(self.recorder)
        r = self.client.patch('/api/supply/rates/%d/' % self.rate.id, {'rate_per_litre': '10.00'}, format='json')
        self.assertEqual(r.status_code, 403)
