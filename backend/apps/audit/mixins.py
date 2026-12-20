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


def diff_snapshots(old: dict, new: dict) -> dict:
    """{field: {'old': a, 'new': b}} for every field whose value changed (label/timestamps ignored)."""
    ignore = {'label', 'created_at', 'updated_at'}
    return {
        key: {'old': old.get(key), 'new': new.get(key)}
        for key in new
        if key not in ignore and old.get(key) != new.get(key)
    }


class AuditedUpdateMixin:
    """PUT/PATCH writes an UPDATE AuditLog row with the old and new value of each changed field.

    Set ``audit_entity`` on the view. Nothing is logged when no field actually changed.
    """
    audit_entity: str | None = None

    def perform_update(self, serializer):
        instance = serializer.instance
        before = snapshot_instance(instance)
        with transaction.atomic():
            saved = serializer.save()
            changes = diff_snapshots(before, snapshot_instance(saved))
            if changes:
                log_audit_event(
                    self.request,
                    entity=self.audit_entity or saved.__class__.__name__,
                    record_id=str(saved.pk),
                    action='UPDATE',
                    change_summary={'label': str(saved), 'changes': changes},
                )
        return saved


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
