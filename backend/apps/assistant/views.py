import logging

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsFarmStaff

from . import service
from .tools import acting_user
from .usage import BudgetExceeded

logger = logging.getLogger(__name__)


class AssistantChatView(APIView):
    """POST {messages: [{role, content}, ...]} -> {reply, tools_used}.

    Any authenticated role (ADMIN, RECORDER, VIEWER) may ask questions: the assistant is
    strictly read-only and exposes the same data those roles can already see in the app.
    """
    permission_classes = [IsFarmStaff]
    throttle_scope = 'assistant'

    def post(self, request):
        messages = service.clean_history(request.data.get('messages'))
        if not messages or messages[-1]['role'] != 'user':
            return Response({'detail': 'Send at least one user message.'}, status=status.HTTP_400_BAD_REQUEST)
        token = acting_user.set(request.user.pk)
        try:
            return Response(service.ask(messages))
        except BudgetExceeded as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_429_TOO_MANY_REQUESTS)
        except service.AssistantUnavailable as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except Exception:  # noqa: BLE001 - upstream/network errors must not leak details
            logger.exception('Assistant request failed')
            return Response(
                {'detail': 'The assistant is temporarily unavailable. Please try again.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        finally:
            acting_user.reset(token)
