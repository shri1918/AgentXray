import logging
import sys


def configure_logging(level: str = "INFO") -> None:
    """Configure structured root logging for AgentXray backend."""
    log_level = getattr(logging, level.upper(), logging.INFO)
    logging.basicConfig(
        level=log_level,
        format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
        stream=sys.stdout,
        force=True,
    )
    # Prevent verbose third-party loggers from leaking sensitive HTTP details.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
