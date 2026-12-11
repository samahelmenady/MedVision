"""ASGI entrypoint for running the AETHRA FastAPI backend via Uvicorn."""

from __future__ import annotations

import uvicorn

from aethra.api.app import create_app
from aethra.core.config import get_settings

app = create_app()


def main() -> None:
    cfg = get_settings()
    uvicorn.run(
        "aethra.api.app:create_app",
        factory=True,
        host=cfg.api_host,
        port=cfg.api_port,
        reload=False,
    )


if __name__ == "__main__":
    main()
