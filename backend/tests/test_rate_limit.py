import pytest
from fastapi import HTTPException

from app.services import rate_limit
from app.services.rate_limit import Limit, RateLimiter


class FakeClock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def test_allows_up_to_limit_then_blocks_until_window_passes():
    clock = FakeClock()
    limiter = RateLimiter(clock)
    limit = Limit(requests=3, window_seconds=60)

    assert [limiter.hit("k", limit) for _ in range(3)] == [None, None, None]
    assert limiter.hit("k", limit) == 60.0

    clock.now += 30
    assert limiter.hit("k", limit) == 30.0  # отказ не продлевает блокировку
    clock.now += 30
    assert limiter.hit("k", limit) is None


def test_keys_are_independent_and_reset_clears():
    limiter = RateLimiter(FakeClock())
    limit = Limit(requests=1, window_seconds=60)
    assert limiter.hit("device-a", limit) is None
    assert limiter.hit("device-b", limit) is None
    assert limiter.hit("device-a", limit) is not None
    limiter.reset("device-a")
    assert limiter.hit("device-a", limit) is None


def test_blocked_does_not_count_request():
    limiter = RateLimiter(FakeClock())
    limit = Limit(requests=1, window_seconds=60)
    for _ in range(5):
        assert limiter.blocked("login", limit) is None
    assert limiter.hit("login", limit) is None
    assert limiter.blocked("login", limit) is not None


def test_enforce_raises_429_with_retry_after(monkeypatch):
    monkeypatch.setattr(rate_limit, "limiter", RateLimiter(FakeClock()))
    limit = Limit(requests=1, window_seconds=120)
    rate_limit.enforce("x", limit)
    with pytest.raises(HTTPException) as exc:
        rate_limit.enforce("x", limit)
    assert exc.value.status_code == 429
    assert exc.value.headers["Retry-After"] == "121"
