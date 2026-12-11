"""Structured logging helper for MedVision (hardware-independent, secret-safe)."""

from __future__ import annotations

import logging
import sys

_FORMAT = "[%(asctime)s] [%(levelname)-8s] [%(name)s] %(message)s"
_DATE_FORMAT = "%Y-%m-%d %H:%M:%S"


def configure_logging(level: str = "INFO") -> None:
    """Configure the root `medvision` logger idempotently."""
    root = logging.getLogger("medvision")
    numeric_level = getattr(logging, level.upper(), logging.INFO)
    root.setLevel(numeric_level)
    root.propagate = False

    if not root.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(logging.Formatter(_FORMAT, datefmt=_DATE_FORMAT))
        root.addHandler(handler)

    for handler in root.handlers:
        handler.setLevel(numeric_level)


def get_logger(name: str, level: str | None = None) -> logging.Logger:
    """Return a namespaced logger under `medvision`."""
    if level is not None:
        configure_logging(level)
    elif not logging.getLogger("medvision").handlers:
        configure_logging("INFO")

    logger_name = name if name.startswith("medvision") else f"medvision.{name}"
    return logging.getLogger(logger_name)
