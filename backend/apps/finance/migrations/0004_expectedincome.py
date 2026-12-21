import django.core.validators
import django.db.models.deletion
from decimal import Decimal
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('finance', '0003_phase2_check_constraints'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='ExpectedIncome',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('month', models.DateField(help_text='First day of the month this expectation applies to', unique=True)),
                ('amount', models.DecimalField(decimal_places=2, help_text='Income expected for the month, in local currency', max_digits=12, validators=[django.core.validators.MinValueValidator(Decimal('0.01'))])),
                ('note', models.CharField(blank=True, default='', max_length=255)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('set_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='expected_income_entries', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'verbose_name': 'Expected Income',
                'verbose_name_plural': 'Expected Income',
                'ordering': ['-month'],
            },
        ),
        migrations.AddConstraint(
            model_name='expectedincome',
            constraint=models.CheckConstraint(condition=models.Q(('amount__gt', 0)), name='expectedincome_amount_gt_0'),
        ),
    ]
