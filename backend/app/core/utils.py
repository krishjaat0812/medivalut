from datetime import datetime, timezone


def utcnow() -> datetime:
    """Return the current UTC time as a naive datetime.

    SQLite stores timestamps without timezone data. Using naive UTC values
    everywhere keeps comparisons consistent.
    """
    return datetime.now(timezone.utc).replace(tzinfo=None)
