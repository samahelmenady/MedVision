"""Lightweight static tests for Phase 5 Docker, proxy, launcher, and root discovery."""

from __future__ import annotations

from pathlib import Path

import yaml

from medvision.core.config import PROJECT_ROOT, _discover_project_root


def test_discover_project_root_handles_repo_and_shallow_wheel_paths(tmp_path: Path) -> None:
    assert (PROJECT_ROOT / "apps" / "api" / "pyproject.toml").is_file()
    fake_site_pkg = tmp_path / "site-packages" / "medvision" / "config.py"
    fake_site_pkg.parent.mkdir(parents=True)
    fake_site_pkg.write_text("# stub", encoding="utf-8")
    discovered = _discover_project_root(fake_site_pkg)
    assert isinstance(discovered, Path)


def test_compose_yaml_defaults_to_mock_and_loopback_only() -> None:
    compose = yaml.safe_load((PROJECT_ROOT / "compose.yaml").read_text(encoding="utf-8"))
    services = compose["services"]
    assert set(services.keys()) == {"api", "web"}

    api = services["api"]
    assert "ports" not in api
    assert "8000" in [str(p) for p in api["expose"]]
    assert "mock" in str(api["environment"]["MEDVISION_INFERENCE_BACKEND"])
    assert "no-new-privileges:true" in api["security_opt"]
    assert not any("models" in str(v) or ".gguf" in str(v) for v in api.get("volumes", []))

    web = services["web"]
    assert web["ports"] == ["127.0.0.1:${MEDVISION_WEB_PORT:-8080}:8080"]
    assert "no-new-privileges:true" in web["security_opt"]
    assert web["depends_on"]["api"]["condition"] == "service_healthy"


def test_dockerignore_excludes_secrets_docs_data_and_weights() -> None:
    lines = {
        line.strip()
        for line in (PROJECT_ROOT / ".dockerignore").read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.strip().startswith("#")
    }
    for required in (
        ".git",
        ".env",
        ".env.*",
        "!.env.example",
        "docs/",
        "archive/",
        "reference/",
        "data/",
        "models/",
        "*.gguf",
        "node_modules/",
        ".venv/",
        "tests/",
    ):
        assert required in lines


def test_dockerfiles_and_nginx_enforce_security_and_limits() -> None:
    api_df = (PROJECT_ROOT / "apps" / "api" / "Dockerfile").read_text(encoding="utf-8")
    assert "USER medvision" in api_df
    assert '"--workers", "1"' in api_df
    assert "fonts-noto-core" in api_df
    assert "fonts-dejavu-core" in api_df
    assert "requirements.lock" in api_df
    assert "MEDVISION_INFERENCE_BACKEND=mock" in api_df

    web_df = (PROJECT_ROOT / "apps" / "web" / "Dockerfile").read_text(encoding="utf-8")
    assert "npm ci" in web_df
    assert "nginxinc/nginx-unprivileged:" in web_df

    nginx = (PROJECT_ROOT / "apps" / "web" / "nginx.conf").read_text(encoding="utf-8")
    assert "listen 8080;" in nginx
    assert "client_max_body_size 110m;" in nginx
    assert "proxy_pass http://api:8000;" in nginx
    assert "proxy_read_timeout 190s;" in nginx


def test_launcher_and_env_example_have_no_hardcoded_drive_paths() -> None:
    launcher = (PROJECT_ROOT / "scripts" / "start_llamacpp_server.ps1").read_text(encoding="utf-8")
    env_example = (PROJECT_ROOT / ".env.example").read_text(encoding="utf-8")
    assert "E:\\" not in launcher
    assert "MEDVISION_LLAMACPP_DIR" in launcher
    assert "E:\\" not in env_example
    assert "MEDVISION_AUTO_CLEANUP_REPORTS=false" in env_example
