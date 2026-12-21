from django.db import migrations, models


def grandfather_existing_users(apps, schema_editor):
    """Accounts that existed before email verification keep working; only new sign-ups must verify."""
    User = apps.get_model('accounts', 'User')
    User.objects.update(email_verified=True)


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0002_public_registration'),
    ]

    operations = [
        migrations.AddField(
            model_name='user',
            name='email_verified',
            field=models.BooleanField(default=False),
        ),
        migrations.RunPython(grandfather_existing_users, migrations.RunPython.noop),
    ]
