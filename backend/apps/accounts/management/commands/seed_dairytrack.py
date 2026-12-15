"""
Management command to seed DairyTrack users and optional demo farm dataset.
Keeps demo data cleanly separated behind the --demo flag.
"""
import math
import secrets
from decimal import Decimal
from datetime import date, timedelta
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.cows.models import Cow
from apps.production.models import MilkCollection, MilkRecord
from apps.supply.models import Buyer, MilkRate, SupplyRecord
from apps.finance.models import Payment


DEMO_COWS = [
    ('COW-001', 'Lakshmi', 'Holstein Friesian Cross', date(2023, 1, 15), 'ACTIVE', Decimal('14.8'), 'Highest yielding cow, calm temperament.'),
    ('COW-002', 'Gauri', 'Jersey Cross', date(2023, 2, 10), 'ACTIVE', Decimal('13.2'), 'High butterfat content, consistent producer.'),
    ('COW-003', 'Kamadhenu', 'Sahiwal', date(2023, 4, 1), 'ACTIVE', Decimal('11.5'), 'Disease resilient indigenous cow.'),
    ('COW-004', 'Nandini', 'Gir Cross', date(2023, 5, 12), 'ACTIVE', Decimal('12.0'), 'Strong appetite, peak lactation phase.'),
    ('COW-005', 'Radha', 'Holstein Friesian Cross', date(2023, 6, 20), 'ACTIVE', Decimal('15.0'), 'Consistent morning producer.'),
    ('COW-006', 'Kaveri', 'Jersey', date(2023, 8, 4), 'ACTIVE', Decimal('10.8'), 'Docile, responsive to scheduled feeds.'),
    ('COW-007', 'Yamuna', 'Red Sindhi Cross', date(2023, 9, 15), 'ACTIVE', Decimal('11.2'), 'Solid evening session yield.'),
    ('COW-008', 'Sita', 'Holstein Friesian Cross', date(2023, 11, 1), 'ACTIVE', Decimal('14.0'), 'Recently calved, yield ramping upward.'),
    ('COW-009', 'Ganga', 'Jersey Cross', date(2023, 12, 10), 'ACTIVE', Decimal('12.5'), 'Very gentle, likes morning grooming.'),
    ('COW-010', 'Saraswati', 'Sahiwal Cross', date(2024, 1, 18), 'ACTIVE', Decimal('9.8'), 'Steady daily yields.'),
    ('COW-011', 'Parvati', 'Holstein Friesian Cross', date(2024, 2, 22), 'ACTIVE', Decimal('13.6'), 'Second lactation cycle.'),
    ('COW-012', 'Bhavani', 'Gir', date(2024, 3, 30), 'ACTIVE', Decimal('10.4'), 'Heat tolerant indigenous breed.'),
    ('COW-013', 'Annapurna', 'Jersey Cross', date(2024, 5, 14), 'DRY', Decimal('0.0'), 'Dry period before expected calving in 4 weeks.'),
    ('COW-014', 'Shanti', 'Holstein Friesian Cross', date(2024, 7, 1), 'SICK', Decimal('0.0'), 'Mastitis treatment in progress. Milk discarded per vet orders.'),
    ('COW-015', 'Tara', 'Local Hill Breed', date(2024, 8, 20), 'ACTIVE', Decimal('8.5'), 'Low volume but high protein density.'),
]


class Command(BaseCommand):
    help = 'Seed DairyTrack role accounts and optionally --demo farm production data.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--password',
            type=str,
            default=None,
            help='Password for seeded accounts (required when DEBUG=False; random in DEBUG=True if omitted).',
        )
        parser.add_argument(
            '--demo',
            action='store_true',
            help='Also populate 15 sample cows, 7-day production, buyer, supply, and payments (DEBUG=True only).',
        )

    def handle(self, *args, **options):
        if options['demo'] and not settings.DEBUG:
            raise CommandError('Refusing to seed --demo farm data when DEBUG is False.')

        seed_password = options['password']
        generated_password = False
        if not seed_password:
            if not settings.DEBUG:
                raise CommandError('Refusing to create accounts without --password when DEBUG is False.')
            seed_password = secrets.token_urlsafe(14)
            generated_password = True
        else:
            validate_password(seed_password)

        with transaction.atomic():
            users_spec = [
                ('owner', seed_password, 'ADMIN', 'Farm', 'Owner', 'owner@dairyfarm.local'),
                ('recorder', seed_password, 'RECORDER', 'Milking', 'Staff', 'recorder@dairyfarm.local'),
                ('viewer', seed_password, 'VIEWER', 'Family', 'Viewer', 'viewer@dairyfarm.local'),
            ]

            for username, password, role, first_name, last_name, email in users_spec:
                user, created = User.objects.get_or_create(
                    username=username,
                    defaults={
                        'role': role,
                        'first_name': first_name,
                        'last_name': last_name,
                        'email': email,
                        'is_staff': role == 'ADMIN',
                    }
                )
                if created:
                    user.set_password(password)
                    user.save()
                    self.stdout.write(self.style.SUCCESS(f'Created user: {username} ({role})'))
                else:
                    self.stdout.write(f'User already exists: {username}')

            if generated_password:
                self.stdout.write(self.style.WARNING(f'Generated one-time dev password for seeded accounts: {seed_password}'))

            if not options['demo']:
                self.stdout.write(self.style.WARNING('Role accounts ready. Pass --demo to seed sample farm data.'))
                return

            recorder_user = User.objects.get(username='recorder')

            # 1. Cows
            cow_map = {}
            base_yields = {}
            for code, name, breed, joined_on, status, base_y, notes in DEMO_COWS:
                cow, _ = Cow.objects.get_or_create(
                    cow_code=code,
                    defaults={
                        'display_name': name,
                        'breed': breed,
                        'joined_on': joined_on,
                        'status': status,
                        'notes': notes,
                    }
                )
                cow_map[code] = cow
                base_yields[code] = base_y

            # 2. Buyer & Rate
            buyer, _ = Buyer.objects.get_or_create(
                name='Apex Dairy Farmers Cooperative Union',
                defaults={
                    'contact_person': 'Ramesh Patel (Procurement Officer)',
                    'phone': '+91 98765 43210',
                    'email': 'procure@apexdairycoop.org',
                    'address': 'Regional Milk Chilling Centre, Sector 4, Anand Taluq',
                    'is_active': True,
                }
            )
            rate, _ = MilkRate.objects.get_or_create(
                effective_from=date(2026, 1, 1),
                defaults={
                    'rate_per_litre': Decimal('42.50'),
                    'effective_to': None,
                    'notes': 'Revised cooperative seasonal rate for A-Grade raw fresh milk.',
                }
            )

            # 3. 7-day production & supply
            today = timezone.localdate()
            active_cows = [c for c in cow_map.values() if c.status == 'ACTIVE']

            for i in range(6, -1, -1):
                target_date = today - timedelta(days=i)
                morning_col, _ = MilkCollection.objects.get_or_create(
                    collection_date=target_date,
                    session='MORNING',
                    defaults={'status': 'COMPLETED', 'notes': 'Morning barn milking'}
                )
                evening_col, _ = MilkCollection.objects.get_or_create(
                    collection_date=target_date,
                    session='EVENING',
                    defaults={'status': 'COMPLETED', 'notes': 'Evening barn milking'}
                )

                day_total = Decimal('0.00')
                for idx, cow in enumerate(active_cows):
                    base = float(base_yields[cow.cow_code])
                    m_var = math.sin(i * 1.5 + idx) * 0.8
                    e_var = math.cos(i * 1.5 + idx) * 0.7
                    m_qty = Decimal(str(round(max(3.0, base * 0.55 + m_var), 2)))
                    e_qty = Decimal(str(round(max(2.5, base * 0.45 + e_var), 2)))

                    MilkRecord.objects.get_or_create(
                        cow=cow,
                        production_date=target_date,
                        session='MORNING',
                        defaults={'quantity_litres': m_qty, 'entered_by': recorder_user}
                    )
                    MilkRecord.objects.get_or_create(
                        cow=cow,
                        production_date=target_date,
                        session='EVENING',
                        defaults={'quantity_litres': e_qty, 'entered_by': recorder_user}
                    )
                    day_total += m_qty + e_qty

                # Supply dispatch
                if not SupplyRecord.objects.filter(buyer=buyer, supply_date=target_date).exists():
                    supplied = max(Decimal('0.00'), day_total - Decimal('6.50'))
                    total_amt = (supplied * rate.rate_per_litre).quantize(Decimal('0.01'))
                    SupplyRecord.objects.create(
                        buyer=buyer,
                        rate=rate,
                        supply_date=target_date,
                        session='FULL_DAY',
                        quantity_litres=supplied,
                        rate_per_litre_applied=rate.rate_per_litre,
                        total_amount=total_amt,
                        notes='Chilling centre tanker pickup',
                    )

            # 4. Sample Payments if none exist
            if not Payment.objects.exists():
                Payment.objects.create(
                    buyer=buyer,
                    payment_date=today - timedelta(days=4),
                    amount=Decimal('25000.00'),
                    method='BANK_TRANSFER',
                    reference_no='NEFT-APEX-884210',
                    notes='Weekly cycle partial settlement',
                )
                Payment.objects.create(
                    buyer=buyer,
                    payment_date=today - timedelta(days=1),
                    amount=Decimal('15000.00'),
                    method='UPI',
                    reference_no='UPI-7741290432',
                    notes='Advance clearance payment',
                )

            self.stdout.write(self.style.SUCCESS('Seeded DairyTrack demo farm dataset successfully.'))
