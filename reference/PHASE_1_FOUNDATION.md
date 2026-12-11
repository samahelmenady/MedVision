# AETHRA Phase 1 — Baseline, Target Architecture, Migration Map & API Contracts

> **Status:** Phase 1 Foundation Document (**PROPOSED DESIGN — NOT YET IMPLEMENTED**)  
> **Branch:** `dev/aethra-v2` (branched from `main` at `86b904f`)  
> **Medical Safety Notice:** AETHRA is intended strictly for educational and research purposes. It is **not** clinically validated, diagnostic, or suitable for clinical decision-making.

---

## 1. Verified Current-State Inventory (Source vs. Root `README.md`)

| Area | Root `README.md` Claim | Verified Actual Codebase State |
|---|---|---|
| Backend | FastAPI + Uvicorn (`backend/main.py`) | **Does not exist.** Entry point is `app.py` launching Gradio (`gradio==5.44.1`). |
| Frontend | React + TypeScript + Tailwind (`frontend/`) | **Does not exist.** UI is `ui/interface.py` (`gr.Blocks`). |
| AI / RAG | LangChain + FAISS + Sentence Transformers + RAG + Chatbot | **Does not exist.** Single-turn `google/medgemma-4b-it` via `transformers==4.55.4`. (`InferenceService.text_only_query` exists in `services/inference.py` but is unused). |
| Tests & Notebooks | `tests/`, `notebooks/`, `.env.example`, `LICENSE` | **None existed** at baseline (`86b904f`). `.env.example` and placeholder `tests/`/`eval/`/`frontend/` were added in Phase 1. |
| Active Modules | — | `app.py`, `config.py`, `models/report_generator.py`, `services/{image_loader,inference,model_manager}.py`, `ui/interface.py`, `utils/{image,logger}.py`. |

---

## 2. Minimal Target Architecture & Dependency Boundaries

### Dependency Rule (Strict Inward Direction)
```text
React UI (Phase 4)
   │  HTTP/JSON (+ SSE/streaming in later phase)
   ▼
FastAPI API Layer (src/aethra/api, Phase 2)
   │  depends on Schemas & Application Services only
   ▼
Application Pipeline & Domain Services (src/aethra/services, Phase 2)
   ├── ImageLoader / DICOM Service
   ├── ImagePreprocessor
   ├── PromptManager (non-diagnostic guardrails)
   ├── ReportService (Markdown + UTF-8 PDF + structured sections)
   └── InferenceBackend Protocol (src/aethra/backends)
           ├── MockBackend (Phase 2 offline testing)
           ├── LlamaCppBackend -> llama-server HTTP (Phase 3, subject to feasibility)
           └── TransformersBackend (reference / fallback)
```

- **Hard rule:** `src/aethra/services` and `src/aethra/api` must **never** import `gradio` or React artifacts, and must **never** import `torch`/`transformers` directly outside `TransformersBackend`.
- **Legacy coexistence:** Root `app.py`, `config.py`, `models/`, `services/`, `ui/`, `utils/` remain untouched and operational until Phase 2/3/4 are verified.

---

## 3. Migration Map (Legacy MedRAX → AETHRA v2)

| Current Legacy Module | Target AETHRA Module (Phase 2–4) | Migration Action |
|---|---|---|
| `config.py` | `src/aethra/core/config.py` | Replace global frozen dataclass side-effects with Pydantic `BaseSettings` + explicit `LOG_LEVEL` + backend config. |
| `utils/logger.py` | `src/aethra/core/logging.py` | Decouple log level from `device != "cpu"`, sanitize logs (never log tokens or PHI). |
| `services/image_loader.py` + `utils/image.py` | `src/aethra/services/dicom.py` + `image_prep.py` | Fix RGB DICOM slicing, `MONOCHROME1`, unconditional `RescaleSlope/Intercept`, multi-frame handling, unify `max_image_dimension` config, remove redundant `verify()` bug. |
| `services/model_manager.py` + `services/inference.py` | `src/aethra/backends/{base,mock,transformers,llamacpp}.py` + `prompt_service.py` | Extract `InferenceBackend` interface, add concurrency lock/semaphore, fix `unload_model` `gc.collect()`, prepare `llama-server` HTTP adapter. |
| `models/report_generator.py` | `src/aethra/services/report_service.py` + `schemas/report.py` | Fix UTF-8/Unicode PDF font (prevent crash on `report.query` and Arabic/symbols), improve section regex parser, stop duplicate `.md`/`.pdf` saves, deduplicate disclaimer constant. |
| `ui/interface.py` (`analyze_image_handler`) | `src/aethra/services/pipeline.py` + `src/aethra/api/routes/*.py` | Move 7-step orchestration out of UI callback into reusable `AnalysisPipeline`; expose via FastAPI. |
| `ui/interface.py` (Presentation) | `frontend/` (Phase 4 React + TS + Vite + Tailwind) | Replace Gradio UI with React workspace connected to FastAPI contracts; retire Gradio only after Phase 4 acceptance. |

---

## 4. Proposed Concrete API Design (PROPOSED — NOT IMPLEMENTED)

Base prefix: `/api/v1`

### 4.1 `GET /api/v1/health`
Returns service readiness, active inference backend, and safe non-secret configuration state.

```json
{
  "status": "ok",
  "service": "aethra-api",
  "backend": {
    "type": "mock",
    "ready": true,
    "model_id": "google/medgemma-4b-it"
  },
  "medical_disclaimer": "Educational and research use only. Not for clinical diagnosis."
}
```
- Status codes: `200 OK` (service up; `backend.ready` may be `false` if model server is warming/unreachable), `503 Service Unavailable` if critical readiness probe fails when strict mode is requested.

### 4.2 `POST /api/v1/analyses`
Accepts `multipart/form-data`:
- `image`: required file (`.jpg`, `.jpeg`, `.png`, `.dcm`, `.dicom`; max size enforced before full decode)
- `analysis_type`: enum (`general`, `findings`, `differential`, `report`, `comparison`, `patient_friendly`; note `comparison` behavior will be gated in Phase 5 unless two-image support is verified)
- `query`: string (non-empty, bounded length)
- `clinical_context`: optional JSON/string (non-identifying notes only; Phase 5)

Response `200 OK` (`application/json`):
```json
{
  "analysis_id": "uuid",
  "report_id": "uuid",
  "created_at": "2026-12-11T12:00:00Z",
  "status": "completed",
  "backend_used": "mock",
  "model_id": "google/medgemma-4b-it",
  "analysis_type": "report",
  "query": "Generate a formal radiology report...",
  "image_metadata": {
    "filename": "synthetic_cxr.dcm",
    "format": "DICOM",
    "width": 512,
    "height": 512,
    "modality": "CR",
    "photometric_interpretation": "MONOCHROME2"
  },
  "sections": {
    "Findings": "...",
    "Impression": "..."
  },
  "raw_text": "...",
  "truncated": false,
  "disclaimer": "Educational and research use only. Not a substitute for professional medical diagnosis."
}
```
Error responses (typed JSON `{ "error": { "code": "...", "message": "...", "details": {...} } }`):
- `400 Bad Request`: empty/corrupt file or invalid parameters
- `413 Content Too Large`: file exceeds `max_image_size_mb`
- `415 Unsupported Media Type`: unsupported file extension/MIME
- `422 Unprocessable Entity`: Pydantic validation error
- `502 Bad Gateway` / `504 Gateway Timeout`: `llama-server` failure or timeout
- `503 Service Unavailable`: model backend not loaded/busy

### 4.3 `GET /api/v1/reports/{report_id}` & `GET /api/v1/reports/{report_id}/export?format=md|pdf`
- `GET /api/v1/reports/{report_id}`: returns stored report JSON metadata & markdown content (`404` if missing).
- `GET /api/v1/reports/{report_id}/export?format=md|pdf`: returns `text/markdown` or `application/pdf` with `Content-Disposition: attachment`, reusing/caching generated artifacts instead of creating duplicate files on every click.

### 4.4 Streaming Approach (Deferred to Phase 3/5)
- Proposed future endpoint: `POST /api/v1/analyses/stream` (Server-Sent Events `text/event-stream`) emitting `status`, `token`, `complete`, and `error` events once backend streaming (`llama-server` SSE / `TextIteratorStreamer`) is verified.

---

## 5. Prioritized Phase 2 DICOM & PDF Correctness Issues + Mandatory Test Cases

### Priority 1 — Critical Medical Image / DICOM Defects (`services/image_loader.py`)
1. **RGB DICOM Row-Truncation Bug (`L237-239`):**
   - Current code: `if pixel_array.ndim == 3 and pixel_array.shape[0] > 1: pixel_array = pixel_array[0]`.
   - Defect: For RGB DICOM `(H, W, 3)` (e.g., ultrasound/color Doppler) or `SamplesPerPixel == 3`, `pixel_array[0]` slices row 0 `(W, 3)` instead of keeping the RGB image!
   - Phase 2 fix & test: Inspect `SamplesPerPixel` / `NumberOfFrames` and `(N, H, W)` vs `(H, W, 3)` vs `(N, H, W, 3)`; write synthetic RGB DICOM unit test asserting output shape `(H, W, 3)` and RGB mode.
2. **`MONOCHROME1` Inversion Missing:**
   - Current code ignores `ds.PhotometricInterpretation == "MONOCHROME1"`, causing inverted grayscale X-rays.
   - Phase 2 fix & test: Invert pixel intensities (`max - val` or `255 - uint8`) when `PhotometricInterpretation == "MONOCHROME1"`; test synthetic `MONOCHROME1` vs `MONOCHROME2` fixtures.
3. **`RescaleSlope` / `RescaleIntercept` Conditional Bug (`L265-282`):**
   - Current code skips `RescaleSlope` and `RescaleIntercept` whenever `WindowCenter`/`WindowWidth` are absent.
   - Phase 2 fix & test: Always apply modality LUT (`pixel * slope + intercept`) before optional VOI windowing; test synthetic CT DICOM with `Slope=1, Intercept=-1024` and no `WindowCenter`.
4. **Multi-frame Normalization Order (`L227-239`):**
   - Current code computes global min/max across all frames before extracting frame 0.
   - Phase 2 fix & test: Extract target frame first, then apply rescale + windowing + min/max normalization.

### Priority 2 — PDF & Report Parsing Defects (`models/report_generator.py`)
1. **PDF Unicode Crash & Corruption (`L275, L300, L310, L317`):**
   - Current code uses built-in `Helvetica` (Latin-1 only). `report.query` (`L300`) and `report.title` (`L275`) crash with `FPDFUnicodeEncodingException` on Arabic or non-Latin-1 text; `section_content` replaces non-Latin-1 chars with `?`.
   - Phase 2 fix & test: Bundle/register a UTF-8 TrueType font (e.g. DejaVuSans / Noto) with `fpdf2`, test PDF generation with Arabic text, clinical symbols (`≤`, `≥`, `°`, `±`), and verify non-empty valid PDF bytes (`%PDF-`).
2. **Duplicate File Creation on Export (`ui/interface.py` `L334, L374, L390`):**
   - Phase 2 fix & test: Deterministic report storage keyed by `report_id`; repeated export requests return cached/idempotent path without spawning duplicate timestamped files.
3. **Section Parser Fragility (`L386-463`):**
   - Fails on numbered/Roman headings like `**I. Anatomy:**` or `**1. Findings:**`.
   - Phase 2 fix & test: Regex-based header parser + truncation warning flag when output stops mid-sentence or hits `max_new_tokens`.

---

## 6. Environment Prerequisites, Licensing, Hardware & `llama.cpp` Unknowns

### Target Python Version Decision & Local Machine Baseline (Checked Read-Only in Phase 1)
- **Adopted Target Python Version:** **Python 3.11** (aligning with `.python-version` = `3.11.13` and `Dockerfile` = `python:3.11-slim`).
- **Known Local Environment Mismatch:** The existing `.venv` on this Windows host uses **Python 3.10.11** (`home = C:\Users\HELAL\AppData\Local\Programs\Python\Python310`). Per Phase 1 constraints, this `.venv` has **not** been deleted or recreated; therefore, local Phase 2 Python code must avoid 3.11-only stdlib features unless gated or run inside a Python 3.11 runtime/container.
- **OS:** Windows (`e:\Bianat\New\my_medrax-2 - Copy`).
- **Installed Python Tools:** `torch==2.6.0`, `transformers==4.55.4`, `gradio==5.44.1`, `fastapi==0.141.1`, `uvicorn==0.52.4`, `pydantic==2.11.10`, `pydicom==3.0.1`, `fpdf2==2.8.4`, `httpx==0.28.1`, `ruff==0.16.4`. **`pytest` is NOT installed.**
- **Frontend Tooling:** `node v24.19.0`, `npm 11.17.0` available.
- **Container / GPU / Runtime:** `docker` not in PATH; `nvidia-smi` not available (no NVIDIA GPU detected on this host); `llama-server` not installed.

### Licensing & Constraints
- **`google/medgemma-4b-it`:** Gated Hugging Face repository under Google's Health AI Developer Foundations terms; requires accepted license and valid `HF_TOKEN` for Hugging Face downloads.
- **CPU `float32` constraint:** Verified in `data/logs/medrax.log` that CPU `float32` inference took ~2.7–7+ minutes per image and hit high memory load (~16 GB RAM).
- **Unknowns to validate in Phase 3 before committing to `llama.cpp`:**
  1. Exact availability and provenance of an official or trusted `medgemma-4b-it` GGUF + matching `mmproj` file compatible with Gemma 3 SigLIP vision (`libmtmd`).
  2. Exact `llama-server` binary release/version for Windows CPU (or WSL2/CUDA) that supports Gemma 3 multimodal image prompts via `/v1/chat/completions`.
  3. Quantization impact (`Q4_K_M` / `Q8_0` + `F16 mmproj`) on vision output quality and RAM usage on this host.
