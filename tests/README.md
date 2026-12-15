# MedVision Automated Test Suite

Pytest unit and API integration suite verifying the MedVision FastAPI backend (`apps/api/src/medvision/`) using deterministic synthetic fixtures only (zero real patient images or PHI).

## Directory Structure

- `conftest.py`: Temporary `MedVisionSettings` fixture (`tmp_settings`) and synthetic image generators (`PNG`, `JPEG`, `MONOCHROME1`/`MONOCHROME2`/RGB/multi-frame/compressed `DICOM`).
- `unit/`:
  - `test_config.py`: `MedVisionSettings` defaults, `PROJECT_ROOT` resolution, and transitional `MEDVISION_` / unprefixed environment variable compatibility.
  - `test_image_service.py`: JPEG/PNG validation, resize, `MONOCHROME1` inversion, RGB DICOM, multi-frame handling, `RescaleSlope`/`RescaleIntercept`, windowing, and corrupted/unsupported DICOM errors.
  - `test_dicom_decoder.py`: Direct unit tests for modular `dicom_decoder` helpers and compatibility exports.
  - `test_report_service.py` & `test_reporting_modules.py`: Section parsing, `StructuredSections` extraction without inventing missing headings, Markdown rendering, truncation detection, Unicode/Arabic PDF export & missing-font guard, history listing, deletion, and TTL cleanup.
  - `test_chat_service.py`: Report-scoped follow-up chat isolation across `report_id`s, deletion cascade (`404`), log hygiene, input bounds, and backend readiness checks.
  - `test_llamacpp_backend.py`: `httpx.MockTransport` unit and FastAPI integration tests covering `/health`, single-image analysis, two-image comparison, follow-up chat, and explicit `503`/`502` failure mapping without mock fallback.
  - `test_pipeline.py`: All 6 analysis modes via `MockBackend`, `ClinicalContext` propagation without logging sensitive text, two-image `run_comparison()`, error handling, and unready backend fail-safe behavior.
  - `test_phase3_reliability.py`: Bounded worker responsiveness/503 saturation, request/pre-decode pixel budgets, atomic storage, chat resurrection guard, opt-in retention, and log/error redaction.
  - `test_evaluation_framework.py`: 24-case JSONL schema, manifest local digest validation, metrics math, mock evaluation run, and strict no-fallback live failure.
  - `test_container_config.py` & `test_ci_workflow.py`: Static validation for `PROJECT_ROOT` discovery, `compose.yaml`, `.dockerignore`, Dockerfiles, `nginx.conf`, launcher parameterization, and `.github/workflows/ci.yml`.
- `integration/`:
  - `test_api.py`: End-to-end FastAPI `TestClient` tests for `/api/v1/health`, `/openapi.json`, `/api/v1/analyses`, `/api/v1/comparisons`, `/api/v1/reports` (list/get/delete/export MD & Arabic PDF), `/api/v1/reports/{report_id}/chat`, error status mapping, and CORS checks.

## Running Tests & Linting

Run from the repository root using the Python 3.11 virtual environment (`.venv311`):

```powershell
.venv311\Scripts\pytest.exe -c apps/api/pyproject.toml -v
.venv311\Scripts\ruff.exe check --config apps/api/pyproject.toml apps/api/src tests evaluation
```

Or directly from `apps/api/`:

```powershell
cd apps/api
..\..\.venv311\Scripts\pytest.exe -v
..\..\.venv311\Scripts\ruff.exe check src ..\..\tests
```

## Model & Safety Notice

- `MockBackend` tests emit **deterministic, non-diagnostic placeholder text**; `test_llamacpp_backend.py` uses `httpx.MockTransport` rather than a live `llama-server` process.
- Live MedGemma (`google/medgemma-4b-it`) GGUF inference requires running `llama-server` externally and setting `MEDVISION_INFERENCE_BACKEND=llamacpp_server`.
