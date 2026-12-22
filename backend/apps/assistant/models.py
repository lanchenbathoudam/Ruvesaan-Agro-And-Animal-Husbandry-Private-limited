from django.db import models


class AssistantUsage(models.Model):
    """Tokens used with paid AI providers, one row per farm-local day."""
    date = models.DateField(unique=True)
    input_tokens = models.PositiveBigIntegerField(default=0)
    output_tokens = models.PositiveBigIntegerField(default=0)
    model_calls = models.PositiveIntegerField(default=0)
