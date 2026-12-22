"""Daily cost cap. Stored in the database so every server process shares one total."""
from django.conf import settings
from django.db.models import F
from django.utils import timezone

from .models import AssistantUsage


class BudgetExceeded(Exception):
    pass


def check_budget() -> None:
    row = AssistantUsage.objects.filter(date=timezone.localdate()).first()
    used = row.input_tokens + row.output_tokens if row else 0
    if used >= settings.ASSISTANT_DAILY_TOKEN_LIMIT:
        raise BudgetExceeded('The assistant has reached its daily limit. Please try again tomorrow.')


def record(input_tokens, output_tokens) -> None:
    row, _ = AssistantUsage.objects.get_or_create(date=timezone.localdate())
    AssistantUsage.objects.filter(pk=row.pk).update(
        input_tokens=F('input_tokens') + (input_tokens or 0),
        output_tokens=F('output_tokens') + (output_tokens or 0),
        model_calls=F('model_calls') + 1,
    )
