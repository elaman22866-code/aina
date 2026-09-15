"""Ограничение частоты запросов в памяти процесса (скользящее окно).

Защищает платный Cloud Vision, регистрацию анонимных устройств (иначе лимит OCR обходится
новым токеном) и вход в админку от перебора паролей. При нескольких экземплярах backend
счётчики у каждого свои — для горизонтального масштабирования перенесите их в Redis.
"""

import time
from collections import defaultdict, deque
from dataclasses import dataclass

from fastapi import HTTPException, Request, status


@dataclass(frozen=True)
class Limit:
    requests: int
    window_seconds: int


class RateLimiter:
    def __init__(self, clock=time.monotonic):
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._clock = clock

    def hit(self, key: str, limit: Limit) -> float | None:
        """Регистрирует запрос. None — разрешено, иначе через сколько секунд можно повторить."""
        retry_after = self.blocked(key, limit)
        if retry_after is None:
            self._hits[key].append(self._clock())
        return retry_after

    def blocked(self, key: str, limit: Limit) -> float | None:
        """Проверяет лимит, не засчитывая запрос (для подсчёта только неудачных попыток входа)."""
        now = self._clock()
        hits = self._hits[key]
        while hits and hits[0] <= now - limit.window_seconds:
            hits.popleft()
        if len(hits) >= limit.requests:
            return round(hits[0] + limit.window_seconds - now, 1)
        return None

    def reset(self, key: str) -> None:
        self._hits.pop(key, None)


limiter = RateLimiter()

# Скан состава — это ручное действие: 20 фото за 10 минут хватит любому покупателю.
OCR_PER_DEVICE = Limit(requests=20, window_seconds=600)
OCR_PER_IP = Limit(requests=60, window_seconds=600)
DEVICE_REGISTRATION_PER_IP = Limit(requests=10, window_seconds=3600)
SUBMISSIONS_PER_DEVICE = Limit(requests=30, window_seconds=3600)
ADMIN_LOGIN_FAILURES_PER_IP = Limit(requests=10, window_seconds=900)


def client_ip(request: Request) -> str:
    # За reverse proxy uvicorn нужно запускать с --proxy-headers --forwarded-allow-ips,
    # тогда request.client содержит реальный адрес клиента.
    return request.client.host if request.client else "unknown"


def enforce(key: str, limit: Limit, message: str = "Слишком много запросов, попробуйте позже") -> None:
    retry_after = limiter.hit(key, limit)
    if retry_after is not None:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"{message} (через {int(retry_after) + 1} с)",
            headers={"Retry-After": str(int(retry_after) + 1)},
        )
