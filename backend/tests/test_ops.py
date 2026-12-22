from unittest.mock import patch

from django.test import TestCase, override_settings


class HealthTests(TestCase):
    def test_healthy(self):
        self.assertEqual(self.client.get('/health/').status_code, 200)

    def test_database_down(self):
        with patch('config.ops.connection.cursor', side_effect=Exception('down')):
            self.assertEqual(self.client.get('/health/').status_code, 503)

    @override_settings(BACKUP_STATUS_FILE='/nonexistent')
    def test_backup_status_needs_login(self):
        self.assertIn(self.client.get('/api/ops/backup-status/').status_code, (401, 403))
