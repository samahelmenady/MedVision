"""Unit tests for MedVisionSettings and transitional environment compatibility."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import pytest
from pydantic import ValidationError

from medvision.core.config import PROJECT_ROOT, AethraSettings, MedVisionSettings


def test_medvision_settings_defaults_and_env_prefix_compatibility(monkeypatch, tmp_path) -> None:
    assert (PROJECT_ROOT / "apps" / "api" / "pyproject.toml").is_file()
    assert (PROJECT_ROOT / ".env.example").is_file()
    defaults = MedVisionSettings(_env_file=None)
    assert defaults.app_name == "MedVision API"
    assert AethraSettings is MedVisionSettings

    # Legacy unprefixed variable works
    monkeypatch.setenv("INFERENCE_BACKEND", "mock")
    monkeypatch.setenv("API_PORT", "8015")
    monkeypatch.setenv("REPORT_DIR", str(tmp_path / "legacy_reports"))
    legacy_cfg = MedVisionSettings(_env_file=None)
    assert legacy_cfg.api_port == 8015
    assert legacy_cfg.report_dir == tmp_path / "legacy_reports"

    # New MEDVISION_ prefixed variable takes precedence over unprefixed
    monkeypatch.setenv("MEDVISION_API_PORT", "8099")
    monkeypatch.setenv("MEDVISION_APP_NAME", "MedVision Custom")
    prefixed_cfg = MedVisionSettings(_env_file=None)
    assert prefixed_cfg.api_port == 8099
    assert prefixed_cfg.app_name == "MedVision Custom"


@pytest.mark.parametrize(
    ("raw_value", "expected"),
    [
        (
            "http://localhost:5173,http://127.0.0.1:5173",
            ["http://localhost:5173", "http://127.0.0.1:5173"],
        ),
        (
            " http://localhost:5173 , , http://127.0.0.1:4173 ",
            ["http://localhost:5173", "http://127.0.0.1:4173"],
        ),
        (
            '["http://localhost:5173", "http://127.0.0.1:5173"]',
            ["http://localhost:5173", "http://127.0.0.1:5173"],
        ),
        ("", []),
        ("   ", []),
    ],
)
def test_cors_origins_accepts_csv_json_and_empty_env_values(
    monkeypatch,
    raw_value: str,
    expected: list[str],
) -> None:
    monkeypatch.delenv("CORS_ORIGINS", raising=False)
    monkeypatch.delenv("AETHRA_CORS_ORIGINS", raising=False)
    monkeypatch.setenv("MEDVISION_CORS_ORIGINS", raw_value)

    cfg = MedVisionSettings(_env_file=None)
    assert cfg.cors_origins == expected


def test_cors_origins_legacy_aliases_and_precedence(monkeypatch) -> None:
    monkeypatch.delenv("MEDVISION_CORS_ORIGINS", raising=False)
    monkeypatch.delenv("CORS_ORIGINS", raising=False)
    monkeypatch.setenv("AETHRA_CORS_ORIGINS", "http://aethra.local:5173")
    assert MedVisionSettings(_env_file=None).cors_origins == ["http://aethra.local:5173"]

    monkeypatch.setenv("CORS_ORIGINS", "http://legacy.local:5173,http://127.0.0.1:5173")
    assert MedVisionSettings(_env_file=None).cors_origins == [
        "http://legacy.local:5173",
        "http://127.0.0.1:5173",
    ]

    monkeypatch.setenv("MEDVISION_CORS_ORIGINS", '["http://primary.local:5173"]')
    assert MedVisionSettings(_env_file=None).cors_origins == ["http://primary.local:5173"]


@pytest.mark.parametrize(
    "invalid_value",
    [
        "[http://localhost:5173",
        '{"origin": "http://localhost:5173"}',
        '["http://localhost:5173", 123]',
    ],
)
def test_cors_origins_rejects_malformed_json_values(monkeypatch, invalid_value: str) -> None:
    monkeypatch.delenv("CORS_ORIGINS", raising=False)
    monkeypatch.delenv("AETHRA_CORS_ORIGINS", raising=False)
    monkeypatch.setenv("MEDVISION_CORS_ORIGINS", invalid_value)

    with pytest.raises(ValidationError):
        MedVisionSettings(_env_file=None)


@pytest.mark.parametrize("cors_format", ["example_json", "csv_dotenv"])
def test_dotenv_example_startup_in_clean_subprocess(tmp_path: Path, cors_format: str) -> None:
    env_example = (PROJECT_ROOT / ".env.example").read_text(encoding="utf-8")
    dotenv_text = env_example.replace(
        "MEDVISION_REPORT_DIR=./data/reports",
        f"MEDVISION_REPORT_DIR={(tmp_path / 'reports').as_posix()}",
    )
    if cors_format == "csv_dotenv":
        dotenv_text = dotenv_text.replace(
            'MEDVISION_CORS_ORIGINS=["http://localhost:5173","http://127.0.0.1:5173"]',
            "MEDVISION_CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173",
        )

    dotenv_path = tmp_path / ".env"
    dotenv_path.write_text(dotenv_text, encoding="utf-8")

    # Strip ambient MedVision/CORS/backend env vars so only the temporary .env drives startup.
    child_env = {
        k: v
        for k, v in os.environ.items()
        if not k.startswith(("MEDVISION_", "AETHRA_"))
        and k not in {"CORS_ORIGINS", "INFERENCE_BACKEND", "API_PORT", "REPORT_DIR"}
    }
    child_env["PYTHONPATH"] = str(PROJECT_ROOT / "apps" / "api" / "src")
    child_env["PYTHONDONTWRITEBYTECODE"] = "1"

    script = (
        "import json; from fastapi.testclient import TestClient; "
        "from medvision.api.app import create_app; "
        "from medvision.core.config import MedVisionSettings; "
        f"cfg = MedVisionSettings(_env_file={str(dotenv_path)!r}); "
        "app = create_app(settings=cfg); "
        "res = TestClient(app).get('/api/v1/health'); "
        "assert res.status_code == 200; "
        "body = res.json(); "
        "assert body['status'] == 'ok'; "
        "assert body['backend']['type'] == 'mock'; "
        "assert body['backend']['ready'] is True; "
        "print(json.dumps(cfg.cors_origins))"
    )
    proc = subprocess.run(  # noqa: S603
        [sys.executable, "-B", "-c", script],
        cwd=str(tmp_path),
        env=child_env,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert proc.returncode == 0, f"stdout={proc.stdout}\nstderr={proc.stderr}"
    assert proc.stdout.strip().splitlines()[-1] == '["http://localhost:5173", "http://127.0.0.1:5173"]'
