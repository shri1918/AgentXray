import asyncio
from collections import defaultdict
from typing import Any, Protocol


class EventBroker(Protocol):
    """Abstract pub/sub broker for project-scoped real-time telemetry events."""

    async def subscribe(self, project_id: str) -> asyncio.Queue[dict[str, Any]]:
        """Subscribe to live events for a project."""
        ...

    async def unsubscribe(
        self,
        project_id: str,
        queue: asyncio.Queue[dict[str, Any]],
    ) -> None:
        """Remove a subscriber queue."""
        ...

    async def publish(self, project_id: str, event: dict[str, Any]) -> None:
        """Broadcast an event to all active subscribers of project_id."""
        ...


class InMemoryEventBroker:
    """Standalone single-instance asyncio Queue broadcaster."""

    def __init__(self, max_queue_size: int = 500) -> None:
        self._subscribers: dict[str, set[asyncio.Queue[dict[str, Any]]]] = defaultdict(set)
        self._max_queue_size = max_queue_size
        self._lock = asyncio.Lock()

    async def subscribe(self, project_id: str) -> asyncio.Queue[dict[str, Any]]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=self._max_queue_size)
        async with self._lock:
            self._subscribers[project_id].add(queue)
        return queue

    async def unsubscribe(
        self,
        project_id: str,
        queue: asyncio.Queue[dict[str, Any]],
    ) -> None:
        async with self._lock:
            queues = self._subscribers.get(project_id)
            if queues is not None:
                queues.discard(queue)
                if not queues:
                    del self._subscribers[project_id]

    async def publish(self, project_id: str, event: dict[str, Any]) -> None:
        async with self._lock:
            queues = list(self._subscribers.get(project_id, ()))
        for queue in queues:
            if queue.full():
                try:
                    queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                queue.put_nowait(event)
            except asyncio.QueueFull:
                pass


event_broker = InMemoryEventBroker()
