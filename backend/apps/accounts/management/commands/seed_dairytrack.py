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
from apps.finance.models import FarmExpense, Payment
from apps.store.models import Product, Sale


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


# (name, category, unit, unit_price, track_stock, stock_quantity, description)
DEMO_PRODUCTS = [
    ('Fresh cow milk', 'MILK', 'LITRE', '60.00', False, '0', 'Fresh farm milk, milked the same day.'),
    ('A2 Gir cow milk', 'MILK', 'LITRE', '90.00', False, '0', 'A2 milk from our indigenous Gir cows.'),
    ('Desi cow ghee', 'DAIRY', 'KG', '1200.00', True, '18', 'Slow-cooked traditional ghee from cultured curd.'),
    ('Fresh curd', 'DAIRY', 'KG', '80.00', True, '25', 'Thick set curd, made fresh every morning.'),
    ('Paneer', 'DAIRY', 'KG', '360.00', True, '10', 'Soft fresh paneer made from whole milk.'),
    ('Buttermilk', 'DAIRY', 'LITRE', '25.00', True, '40', 'Spiced chaas, chilled and ready to drink.'),
    ('Cow dung (gobar)', 'DUNG', 'TRACTOR_LOAD', '1500.00', True, '6', 'Well-rotted cow dung, one tractor trolley.'),
    ('Vermicompost (25 kg bag)', 'COMPOST', 'BAG', '350.00', True, '40', 'Rich organic vermicompost for kitchen gardens and fields.'),
    ('Farmyard compost', 'COMPOST', 'KG', '12.00', True, '500', 'Mature compost, sold loose by weight.'),
]

# (days_ago, product name, quantity, customer, payment method, status)
DEMO_SALES = [
    (13, 'Desi cow ghee', '2.00', 'Meena Traders', 'UPI', 'PAID'),
    (12, 'Fresh curd', '6.00', 'Sharma Sweets', 'CASH', 'PAID'),
    (11, 'Paneer', '3.50', 'Hotel Annapurna', 'BANK_TRANSFER', 'PAID'),
    (10, 'Vermicompost (25 kg bag)', '8.00', 'Green Valley Nursery', 'UPI', 'PAID'),
    (9, 'Buttermilk', '15.00', 'Sharma Sweets', 'CASH', 'PAID'),
    (8, 'Cow dung (gobar)', '1.00', 'Ravi Kumar', 'CASH', 'PAID'),
    (7, 'Desi cow ghee', '1.50', 'Priya Nair', 'UPI', 'PAID'),
    (6, 'Farmyard compost', '120.00', 'Green Valley Nursery', 'BANK_TRANSFER', 'PENDING'),
    (5, 'Fresh curd', '4.00', 'Hotel Annapurna', 'BANK_TRANSFER', 'PAID'),
    (4, 'Paneer', '2.00', 'Anita Joshi', 'UPI', 'PAID'),
    (3, 'Vermicompost (25 kg bag)', '3.00', 'Ravi Kumar', 'CASH', 'PAID'),
    (2, 'Desi cow ghee', '1.00', 'Meena Traders', 'UPI', 'PENDING'),
    (1, 'Buttermilk', '10.00', 'Hotel Annapurna', 'CASH', 'PAID'),
    (0, 'Fresh curd', '2.50', 'Anita Joshi', 'UPI', 'PAID'),
]

# (days_ago, category, amount, description, vendor)
DEMO_EXPENSES = [
    (28, 'FEED', '18500.00', 'Cattle feed, 10 sacks', 'Shree Agro Feeds'),
    (26, 'VETERINARY', '2200.00', 'Routine health check-up', 'Dr. Patil Vet Clinic'),
    (24, 'LABOR', '24000.00', 'Monthly wages, milking staff', ''),
    (21, 'UTILITIES', '4800.00', 'Electricity bill, milking machine and chiller', 'State Electricity Board'),
    (19, 'FEED', '9200.00', 'Green fodder and silage', 'Kisan Fodder Supply'),
    (16, 'MEDICINE', '1750.00', 'Mineral supplement and dewormer', 'Pashu Pharmacy'),
    (14, 'EQUIPMENT', '3600.00', 'Milking machine service and spare parts', 'DairyTech Services'),
    (11, 'TRANSPORT', '2900.00', 'Diesel for tanker pickups', 'Highway Fuels'),
    (9, 'FEED', '17800.00', 'Cattle feed, 10 sacks', 'Shree Agro Feeds'),
    (6, 'VETERINARY', '4500.00', 'Mastitis treatment (COW-014)', 'Dr. Patil Vet Clinic'),
    (3, 'UTILITIES', '1200.00', 'Water pump repair', 'Local electrician'),
    (1, 'OTHER', '800.00', 'Cleaning supplies for the milking shed', 'Raj General Store'),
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

    def _seed_store_and_extras(self, recorder_user, cow_map, today, seed_password):
        """Farm Store catalogue and sales, farm expenses, and demo public accounts. Safe to re-run."""
        from apps.accounts.serializers import TERMS_VERSION

        # Farm Store products
        products = {}
        for name, category, unit, price, track, stock, description in DEMO_PRODUCTS:
            product, _ = Product.objects.get_or_create(
                name=name,
                defaults={
                    'category': category,
                    'unit': unit,
                    'unit_price': Decimal(price),
                    'track_stock': track,
                    'stock_quantity': Decimal(stock),
                    'description': description,
                },
            )
            products[name] = product

        # One livestock listing (hidden from the public catalogue by design)
        tara = cow_map.get('COW-015')
        if tara and not Product.objects.filter(cow=tara).exists():
            Product.objects.create(
                name='Tara (Local Hill Breed)', category='COW', unit='HEAD', unit_price=Decimal('45000.00'),
                track_stock=True, stock_quantity=Decimal('1.00'), cow=tara,
                description='Healthy local hill breed cow, regular milker.',
            )

        # Store sales
        if not Sale.objects.exists():
            for days_ago, product_name, qty, customer, method, status in DEMO_SALES:
                product = products[product_name]
                quantity = Decimal(qty)
                Sale.objects.create(
                    product=product,
                    sale_date=today - timedelta(days=days_ago),
                    customer_name=customer,
                    quantity=quantity,
                    unit_price=product.unit_price,
                    total_amount=Sale.compute_total(quantity, product.unit_price),
                    payment_method=method,
                    payment_status=status,
                    sold_by=recorder_user,
                )

        # Farm expenses
        if not FarmExpense.objects.exists():
            for days_ago, category, amount, description, vendor in DEMO_EXPENSES:
                FarmExpense.objects.create(
                    expense_date=today - timedelta(days=days_ago),
                    category=category,
                    amount=Decimal(amount),
                    description=description,
                    vendor=vendor,
                    entered_by=recorder_user,
                )

        # Public demo accounts (same access as anyone who registers on the Register page)
        for username, role, first, last in (
            ('demo_buyer', 'BUYER', 'Demo', 'Buyer'),
            ('demo_viewer', 'VIEWER', 'Demo', 'Viewer'),
        ):
            user, created = User.objects.get_or_create(
                username=username,
                defaults={
                    'role': role,
                    'first_name': first,
                    'last_name': last,
                    'email': f'{username}@example.com',
                    'is_self_registered': True,
                    'email_verified': True,
                    'terms_accepted_at': timezone.now(),
                    'terms_version': TERMS_VERSION,
                },
            )
            if created:
                user.set_password(seed_password)
                user.save()
                self.stdout.write(self.style.SUCCESS(f'Created public demo user: {username} ({role})'))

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

            self._seed_store_and_extras(recorder_user, cow_map, today, seed_password)

            self.stdout.write(self.style.SUCCESS('Seeded DairyTrack demo farm dataset successfully.'))
