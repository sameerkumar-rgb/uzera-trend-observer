import threading

from supabase import create_client, Client
from backend.config import SUPABASE_URL, SUPABASE_SERVICE_KEY

_client: Client | None = None
_lock = threading.Lock()


def get_supabase() -> Client:
    global _client
    if _client is None:
        with _lock:
            # Double-check after acquiring lock
            if _client is None:
                if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
                    raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_KEY must be set")
                _client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
    return _client
