# MedVision Frontend (`React + TypeScript + Vite + Tailwind CSS`)

Single-page medical image analysis workspace for **MedVision**, integrated with the FastAPI v1 backend (`src/medvision/`).

## Role & Implemented Features

- **Medical Image Viewer:** Drag-and-drop and file upload for `JPEG`, `PNG`, and `DICOM` (`.dcm`, `.dicom`) up to 50 MB, browser preview + zoom/pan/brightness/contrast HUD controls for JPEG/PNG, metadata/processing notice for raw DICOM, synthetic canvas sample loader, and side-by-side `Current` / `Prior` image comparison (`POST /api/v1/comparisons`).
- **Analysis Controls & Clinical Context:** Six analysis modes (`general`, `findings`, `differential`, `report`, `comparison`, `patient_friendly`), editable clinical query (`1–4000` chars), and optional non-identifying `ClinicalContext` (`age`, `sex`, `symptoms`, `clinical_history`, `examination_notes`).
- **Structured Results, Chat & History:** Structured report sections (`Report` / `Markdown` tabs, truncation warnings, DICOM/comparison metadata), report-scoped follow-up chat (`Follow-up chat`), local persisted report history drawer with deletion, and `.md` / Unicode PDF exports.

## Development & Verification Commands

Run from `frontend/` (with the FastAPI backend listening on `http://127.0.0.1:8000` so Vite proxies `/api` requests):

```bash
npm install
npm run dev          # Vite dev server (default: http://127.0.0.1:5173)
npm run typecheck    # TypeScript check (tsc --noEmit)
npm test             # Unit & UI integration tests (vitest run)
npm run build        # Typecheck + production bundle -> frontend/dist/
```

To start the FastAPI backend in another terminal from the repository root:

```powershell
$env:PYTHONPATH = "src"
$env:INFERENCE_BACKEND = "mock"
.venv311\Scripts\python.exe -m uvicorn medvision.api.app:create_app --factory --host 127.0.0.1 --port 8000
```

## Model & Safety Notice

- **Current Inference Mode:** The FastAPI backend currently runs with `MockBackend`, which generates **deterministic, non-diagnostic placeholder outputs and technical metadata comparisons only**.
- **MedGemma & `llama.cpp` Status:** Real `google/medgemma-4b-it` inference is **not yet connected** to the FastAPI backend, and `llama.cpp` runtime integration (Phase 3) is currently deferred.
- **Educational Use Only:** Outputs must not be treated as clinical diagnoses or used with identifiable patient data.
