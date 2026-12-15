# MedVision Web Workspace (`apps/web/`, React + TypeScript + Vite + Tailwind CSS)

Single-page editorial landing and medical image analysis workspace for **MedVision**, integrated with the FastAPI v1 backend (`apps/api/src/medvision/`).

## Role & Implemented Features

- **Landing & Hash Routing:** `#top` editorial overview with circular hero presentation and `#workspace` transition into the analysis workspace.
- **Medical Image Viewer:** Drag-and-drop and file upload for `JPEG`, `PNG`, and `DICOM` (`.dcm`, `.dicom`) up to 50 MB, browser preview + zoom/pan/brightness/contrast/invert HUD controls for JPEG/PNG, metadata/processing notice for raw DICOM, synthetic preset thumbnails, and side-by-side `Current` / `Prior` image comparison (`POST /api/v1/comparisons`).
- **Analysis Controls & Clinical Context:** Six balanced analysis modes (`general`, `findings`, `differential`, `report`, `comparison`, `patient_friendly`), editable clinical query (`1–4000` chars), and optional non-identifying `ClinicalContext` (`age`, `sex`, `symptoms`, `clinical_history`, `examination_notes`).
- **Structured Results, Chat & History:** Structured report sections (`Report` / `Markdown` tabs, truncation warnings, DICOM/comparison metadata), report-scoped follow-up chat (`Follow-up chat`), local persisted report history drawer with deletion, and `.md` / Unicode PDF exports.

## Development & Verification Commands

Run from `apps/web/` (with the FastAPI backend listening on `http://127.0.0.1:8000` so Vite proxies `/api` requests):

```bash
npm ci
npm run dev          # Vite dev server (default: http://127.0.0.1:5173)
npm run typecheck    # TypeScript check (tsc --noEmit)
npm test -- --run    # Unit & UI integration tests (vitest run)
npm run build        # Typecheck + production bundle -> apps/web/dist/
```

To start the FastAPI backend in another terminal from the repository root (after `python -m pip install -c apps/api/requirements.lock -e "apps/api[dev]"`):

```powershell
$env:MEDVISION_INFERENCE_BACKEND = "mock"
.venv311\Scripts\python.exe -m uvicorn medvision.api.app:create_app --factory --host 127.0.0.1 --port 8000
```

## Model & Safety Notice

- When FastAPI runs with the default `MockBackend`, outputs are **deterministic, non-diagnostic placeholder outputs and technical metadata comparisons only**.
- Educational & research use only: outputs must never be treated as clinical diagnoses or used with identifiable patient data.
