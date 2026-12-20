"""Reusable view mixins for audit logging."""
import logging

from django.db import transaction
from django.db.models import ProtectedError, RestrictedError
from rest_framework import status
from rest_framework.exceptions import APIException

from .utils import log_audit_event

logger = logging.getLogger(__name__)


class DeleteBlocked(APIException):
    """HTTP 409: the record is referenced elsewhere and cannot be removed."""
    status_code = status.HTTP_409_CONFLICT
    default_detail = 'This record is linked to other records and cannot be deleted.'
    default_code = 'delete_blocked'


def snapshot_instance(instance) -> dict:
    """JSON-safe copy of a model instance's concrete fields, for the audit trail."""
    data = {}
    for field in instance._meta.concrete_fields:
        value = getattr(instance, field.attname)
        data[field.name] = value if value is None or isinstance(value, (bool, int)) else str(value)
    data['label'] = str(instance)
    return data


class AuditedDestroyMixin:
    """DELETE writes an AuditLog row holding the deleted values; blocked deletes return 409.

    Set ``delete_blocked_message`` on the view for a friendlier explanation.
    """
    audit_entity: str | None = None
    delete_blocked_message: str | None = None

    def perform_destroy(self, instance):
        entity = self.audit_entity or instance.__class__.__name__
        record_id = str(instance.pk)
        snapshot = snapshot_instance(instance)
        try:
            with transaction.atomic():
                instance.delete()
        except (ProtectedError, RestrictedError):
            raise DeleteBlocked(self.delete_blocked_message or DeleteBlocked.default_detail)
        log_audit_event(self.request, entity=entity, record_id=record_id, action='DELETE', change_summary=snapshot)
