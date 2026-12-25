import time
from threading import Lock


class RateLimiter:
    """In memory, which is enough while one API instance runs."""

    def __init__(self, max_events: int, window_seconds: int) -> None:
        self.max_events = max_events
        self.window_seconds = window_seconds
        self._times: dict[str, list[float]] = {}
        self._lock = Lock()

    def _allows(self, key: str) -> bool:
        oldest = time.monotonic() - self.window_seconds
        self._times = {
            k: kept
            for k, times in self._times.items()
            if (kept := [t for t in times if t > oldest])
        }
        return len(self._times.get(key, [])) < self.max_events

    def _record(self, key: str) -> None:
        self._times.setdefault(key, []).append(time.monotonic())

    def allows(self, key: str) -> bool:
        with self._lock:
            return self._allows(key)

    def record(self, key: str) -> None:
        with self._lock:
            self._record(key)

    def hit(self, key: str) -> bool:
        """Check and count in one step, so parallel tries cannot slip through."""
        with self._lock:
            allowed = self._allows(key)
            if allowed:
                self._record(key)
            return allowed

    def give_back(self, key: str) -> None:
        """Take back one hit that turned out not to count."""
        with self._lock:
            if times := self._times.get(key):
                times.pop()

    def forget(self, key: str) -> None:
        with self._lock:
            self._times.pop(key, None)

    def clear(self) -> None:
        with self._lock:
            self._times.clear()


# A whole dorm can share one IP address, so this only stops floods.
order_limiter = RateLimiter(max_events=30, window_seconds=600)
coupon_limiter = RateLimiter(max_events=30, window_seconds=900)  # wrong codes and phones
message_limiter = RateLimiter(max_events=10, window_seconds=3600)
login_limiter = RateLimiter(max_events=5, window_seconds=900)
# Across all addresses. Someone who trips it blocks new logins for a while, but not open sessions.
all_logins_limiter = RateLimiter(max_events=100, window_seconds=900)

# Login codes for customers. The address limit keeps a stranger from flooding someone's inbox,
# the last one protects the daily limit of the email service.
code_limiter = RateLimiter(max_events=30, window_seconds=3600)
address_code_limiter = RateLimiter(max_events=5, window_seconds=3600)
all_codes_limiter = RateLimiter(max_events=100, window_seconds=3600)
code_entry_limiter = RateLimiter(max_events=30, window_seconds=900)
