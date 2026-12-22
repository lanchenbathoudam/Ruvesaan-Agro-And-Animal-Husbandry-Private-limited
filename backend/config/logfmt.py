import json
import logging


class JsonFormatter(logging.Formatter):
    def format(self, record):
        data = {'time': self.formatTime(record), 'level': record.levelname,
                'logger': record.name, 'message': record.getMessage()}
        if record.exc_info:
            data['exception'] = self.formatException(record.exc_info)
        return json.dumps(data)
