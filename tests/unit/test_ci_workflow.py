"""Lightweight static checks for the Phase 6 GitHub Actions CI workflow."""

from __future__ import annotations

import yaml

from medvision.core.config import PROJECT_ROOT


def test_ci_workflow_is_least_privilege_secret_free_and_non_deploying() -> None:
    wf_path = PROJECT_ROOT / ".github" / "workflows" / "ci.yml"
    raw = wf_path.read_text(encoding="utf-8")
    data = yaml.safe_load(raw)

    assert data["permissions"] == {"contents": "read"}
    assert data["concurrency"]["cancel-in-progress"] is True

    triggers = data.get("on", data.get(True))
    assert "pull_request" in triggers
    assert "push" in triggers
    assert "workflow_dispatch" in triggers

    assert "secrets." not in raw
    for forbidden in ("build-push-action", "packages: write", "npm publish", "gh release"):
        assert forbidden not in raw

    jobs = data["jobs"]
    assert {"backend", "frontend", "mock-eval", "docker-smoke"}.issubset(jobs.keys())
    for job_name, job in jobs.items():
        assert isinstance(job.get("timeout-minutes"), int) and job["timeout-minutes"] > 0, (
            f"Missing timeout-minutes on job {job_name}"
        )

    assert "requirements.lock" in raw
    assert "ruff check --config apps/api/pyproject.toml apps/api/src tests evaluation" in raw
    assert "python -m pytest -c apps/api/pyproject.toml" in raw
    assert "npm ci" in raw
    assert "npm run typecheck" in raw
    assert "npm test -- --run" in raw
    assert "npm run build" in raw
    assert "evaluation/run.py" in raw
    assert "docker compose config --quiet" in raw
    assert "docker compose down -v --remove-orphans" in raw
