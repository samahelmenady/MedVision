# MedVision Automated Test Suite

Pytest unit and API integration suite verifying the MedVision FastAPI backend (`src/medvision/`) using deterministic synthetic fixtures only (zero real patient images or PHI).

## Directory Structure

- `conftest.py`: Temporary `MedVisionSettings` fixture (`tmp_settings`) and synthetic image generators (`PNG`, `JPEG`, `MONOCHROME1`/`MONOCHROME2`/RGB/multi-frame/compressed `DICOM`).
- `unit/`:
  - `test_config.py`: `MedVisionSettings` defaults and transitional `MEDVISION_` / unprefixed environment variable compatibility.
  - `test_image_service.py`: JPEG/PNG validation, resize, `MONOCHROME1` inversion, RGB DICOM, multi-frame handling, `RescaleSlope`/`RescaleIntercept`, windowing, and corrupted/unsupported DICOM errors.
  - `test_dicom_decoder.py`: Direct unit tests for modular `dicom_decoder` helpers and compatibility exports.
  - `test_report_service.py` & `test_reporting_modules.py`: Section parsing, `StructuredSections` extraction without inventing missing headings, Markdown rendering, truncation detection, Unicode/Arabic PDF export & missing-font guard, history listing, deletion, and TTL cleanup.
  - `test_chat_service.py`: Report-scoped follow-up chat isolation across `report_id`s, deletion cascade (`404`), log hygiene, input bounds, and backend readiness checks.
  - `test_pipeline.py`: All 6 analysis modes via `MockBackend`, `ClinicalContext` propagation without logging sensitive text, two-image `run_comparison()`, error handling, and Phase 3 placeholder safety.
- `integration/`:
  - `test_api.py`: End-to-end FastAPI `TestClient` tests for `/api/v1/health`, `/openapi.json`, `/api/v1/analyses`, `/api/v1/comparisons`, `/api/v1/reports` (list/get/delete/export MD & Arabic PDF), `/api/v1/reports/{report_id}/chat`, error status mapping, and CORS checks.

## Running Tests & Linting

Run from the repository root using the Python 3.11 virtual environment (`.venv311`):

```powershell
.venv311\Scripts\pytest.exe -v
.venv311\Scripts\ruff.exe check src tests
```

## Model & Safety Notice

- All backend tests run against `MockBackend`, which emits **deterministic, non-diagnostic placeholder text** for verification purposes only.
- Real `google/medgemma-4b-it` weights are **not connected** to the FastAPI backend yet, and `llama.cpp` integration (Phase 3) is currently deferred.
