import json
import logging


class JsonFormatter(logging.Formatter):
    """One JSON object per line. Never log request bodies or query strings."""

    EXTRA_KEYS = (
        "request_id",
        "method",
        "path",
        "status",
        "duration_ms",
        "endpoint",
        "primary_model",
        "model_used",
        "fallback_errors",
        "latency_ms",
        "ttft_ms",
        "rewrite_ms",
        "embed_ms",
        "retrieval_ms",
    )

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "ts": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
        }
        for key in self.EXTRA_KEYS:
            if hasattr(record, key):
                payload[key] = getattr(record, key)
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)


def configure_logging(level: str) -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level)