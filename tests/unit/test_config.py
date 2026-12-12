"""Unit tests for MedVisionSettings and transitional environment compatibility."""

from __future__ import annotations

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
