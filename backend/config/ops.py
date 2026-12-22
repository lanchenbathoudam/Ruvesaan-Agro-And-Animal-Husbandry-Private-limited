"""Health check, backup status and JSON log formatting."""
import logging
from pathlib import Path

from django.conf import settings
from django.db import connection
from django.http import JsonResponse
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminRole


def health(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
    except Exception:
        logging.getLogger('apps.ops').exception('Health check: database unavailable')
        return JsonResponse({'status': 'unavailable'}, status=503)
    return JsonResponse({'status': 'ok'})


@api_view(['GET'])
@permission_classes([IsAdminRole])
def backup_status(request):
    try:
        last = Path(settings.BACKUP_STATUS_FILE).read_text().strip()
    except OSError:
        last = None
    return Response({'last_backup': last or None})
