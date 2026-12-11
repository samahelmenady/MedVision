# MedVision — Multimodal Medical Image Analysis Platform

**MedVision** is a modular medical image analysis workspace built with **FastAPI (Python 3.11)** and **React + TypeScript + Vite + Tailwind CSS**.

> **Medical & Safety Disclaimer:** MedVision is strictly for **educational and research purposes only**. It is **not clinically validated** and must **never** be used for clinical diagnosis, treatment decisions, or with identifiable patient data (PHI).

---

## Current Project & Model Status

- **Active Backend Mode (`MockBackend`):** The FastAPI service currently runs on `MockBackend`, producing **deterministic, non-diagnostic placeholder outputs** and technical image metadata comparisons for development and testing.
- **MedGemma & `llama.cpp` Status:** Real `google/medgemma-4b-it` inference is **not yet connected** to the `medvision` FastAPI backend, and `llama.cpp` runtime integration (Phase 3) is currently deferred due to local hardware constraints.
- **Project Lineage:** Originally evolved from an earlier Gradio prototype (*MedRAX*, archived locally outside version control under `archive/medrax-v1/` and excluded from Git) and previously scaffolded under the working codename *AETHRA* before unifying under **MedVision**.

---

## Architecture Overview

```text
MedVision/
├── src/medvision/               # FastAPI Backend & Domain Services (Python 3.11)
│   ├── main.py                  # Uvicorn ASGI entrypoint (medvision.api.app:create_app)
│   ├── core/                    # MedVisionSettings (MEDVISION_* + legacy env aliases), logging, exceptions
│   ├── schemas/                 # Pydantic v2 contracts (analysis, report, chat, common)
│   ├── backends/                # InferenceBackend abstraction + MockBackend + Phase 3 placeholders
│   ├── services/
│   │   ├── imaging/             # JPEG/PNG validation + DICOM LUT/Windowing/MONOCHROME1/RGB decoding
│   │   ├── reporting/           # Parsing, Markdown renderer, Arabic/Unicode fpdf2 exporter, local persistence
│   │   ├── prompt_service.py    # Mode-specific non-diagnostic prompts + ClinicalContext builder
│   │   ├── chat_service.py      # Report-scoped follow-up chat persistence
│   │   └── pipeline.py          # Single-image analysis & two-image comparison orchestration
│   └── api/routes/              # Modular v1 routers (/health, /analyses, /comparisons, /reports, /chat)
├── frontend/                    # React + TypeScript + Vite + Tailwind Feature-Based UI
│   ├── public/                  # Optimized MedVision logo & favicon
│   └── src/
│       ├── components/          # Shared app shell (Header, SettingsModal, Toast)
│       ├── features/            # Feature modules: viewer/, analysis/, report/, chat/, history/
│       ├── services/apiClient.ts
│       └── types/api.ts
├── tests/                       # Synthetic-fixture pytest unit & FastAPI integration suite
├── eval/                        # Placeholder for Phase 6 model evaluation
├── pyproject.toml               # Python package & pytest/Ruff configuration
└── .env.example                 # Sanitized environment configuration template
```

---

## Implemented FastAPI Endpoints (`/api/v1`)

- `GET /api/v1/health` — Service status, active inference backend readiness, retention policy, and disclaimer.
- `POST /api/v1/analyses` — Upload `JPEG`, `PNG`, or `DICOM` with `analysis_type` (`general`, `findings`, `differential`, `report`, `comparison`, `patient_friendly`), `query`, and optional `clinical_context`.
- `POST /api/v1/comparisons` — Side-by-side two-image upload (`current_image` + `prior_image`) with technical metadata comparison.
- `GET /api/v1/reports` & `GET /api/v1/reports/{report_id}` — List and retrieve locally persisted reports.
- `DELETE /api/v1/reports/{report_id}` — Permanently delete a report bundle and its associated chat history.
- `GET /api/v1/reports/{report_id}/export?format=md|pdf` — Export Markdown or Arabic/Unicode-capable PDF without duplicate artifacts.
- `GET` / `POST /api/v1/reports/{report_id}/chat` — Strictly report-scoped follow-up conversation.

---

## Running Locally (Development)

### 1. Backend (FastAPI with `MockBackend`)

```powershell
$env:PYTHONPATH = "src"
$env:MEDVISION_INFERENCE_BACKEND = "mock"
.venv311\Scripts\python.exe -m uvicorn medvision.api.app:create_app --factory --host 127.0.0.1 --port 8000
```

Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173` (Vite proxies `/api` requests to `http://127.0.0.1:8000`).

---

## Automated Verification

```powershell
# Backend tests & linter
.venv311\Scripts\pytest.exe -v
.venv311\Scripts\ruff.exe check src tests

# Frontend typecheck, unit/integration tests & build
cd frontend
npm run typecheck
npm test
npm run build
```
