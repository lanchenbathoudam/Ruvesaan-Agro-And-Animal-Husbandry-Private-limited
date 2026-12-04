import django.core.validators
from decimal import Decimal
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('production', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='milkcollection',
            name='measured_total_litres',
            field=models.DecimalField(
                blank=True, decimal_places=2, max_digits=8, null=True,
                validators=[django.core.validators.MinValueValidator(Decimal('0.00'))],
                help_text='Whole-herd milk total measured for this session (e.g. bulk tank / cans); independent of per-cow entries',
            ),
        ),
    ]
