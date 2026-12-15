# MedVision

**Local-first multimodal medical image analysis, powered by a 4B-parameter vision-language model (MedGemma-4B-IT) running on-device via `llama.cpp`.**

![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Model](https://img.shields.io/badge/Model-MedGemma%204B%20(Q4__K__M)-523048)

> **Research & educational prototype.** Not a medical device and not intended for clinical decisions or identifiable patient data.

<img width="1917" height="912" alt="Screenshot 2026-12-12 233525" src="https://github.com/user-attachments/assets/cfcb4f6c-af8d-4ef6-9c51-2d7945e1dd07" />


## Demo

[Video Walkthrough](https://drive.google.com/file/d/1wZ_mN5mTFtqnQhOQed2ctmem3v2IO1fR/view?usp=sharing)



https://github.com/user-attachments/assets/676c6c5c-74b3-4d76-8358-f83cf0420836



## Overview

MedVision brings medical image viewing, mode-specific multimodal prompting, structured reports, PDF/Markdown export, and report-scoped follow-up chat into one workspace.

When configured with a local `llama-server`, inference runs entirely on-device without relying on cloud AI APIs.

## The Model: MedGemma 4B (Multimodal)

MedVision uses **[`google/medgemma-4b-it`](https://huggingface.co/google/medgemma-4b-it)**, a 4-billion-parameter medical vision-language model served locally through `llama.cpp`.

- **Quantized:** Q4_K_M (~2.5 GB) with an F16 vision projector (~0.85 GB), optimized for local inference on compatible hardware.
- **Multimodal:** Processes medical images alongside textual clinical context.
- **Local inference:** No external AI API is required when using a local model server.
- **Mock backend:** Supports development and testing without loading model weights or performing real image understanding.

## Features

- **Six analysis modes:** General, Findings, Differential, Report, Comparison, and Patient-Friendly.
- **Medical image processing:** JPEG, PNG, and DICOM support, including windowing, rescale, MONOCHROME1, selected YBR conversions, and first-frame extraction from multi-frame DICOM.
- **Structured reports:** Markdown and Unicode/Arabic PDF export with compatible fonts.
- **Interactive AI chat:** Report-scoped follow-up questions and contextual responses.
- **Local report history:** Persistent reports with optional automatic cleanup.
- **Resource management:** Bounded uploads, memory-aware image processing, and cancellation-safe inference scheduling.
- **Pluggable backends:** Local `llamacpp_server` inference and an offline `mock` backend.

## Architecture

```mermaid
flowchart LR
    U["Browser"] --> W["React + Vite UI"]
    W -->|/api| API["FastAPI"]
    API --> IMG["Image / DICOM Processing"]
    IMG --> PRM["Prompt Service · 6 Modes"]
    PRM --> INF["Inference Backend"]
    INF -->|HTTP| LL["llama-server · MedGemma-4B-IT"]
    INF --> RPT["Report Service"]
    API --> CHAT["Follow-up Chat"]
    RPT --> CHAT
    RPT --> EXP["PDF / Markdown Export"]
    RPT --> FS[("Local Storage")]
```

## Tech Stack

| Layer | Technologies |
|---|---|
| Model | MedGemma-4B-IT, GGUF Q4_K_M, F16 mmproj |
| Inference | llama.cpp, llama-server |
| Backend | Python, FastAPI, Pydantic v2, HTTPX |
| Imaging & Export | pydicom, Pillow, NumPy, fpdf2 |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| Testing | Pytest, Ruff, Vitest |
| Infrastructure | Docker Compose, Nginx, GitHub Actions |

## Engineering Quality

- **26 focused backend regression tests passed.**
- **17 frontend tests passed.**
- 24 synthetic software evaluation cases.
- Successful Ruff, TypeScript, and frontend production build checks.
- Zero reported npm vulnerabilities at the time of the final audit.
- Cancellation-safe inference scheduling and bounded request processing.
- Automated CI configuration for Windows and Linux.

Evaluation focuses on software behavior rather than clinical accuracy.

## Quick Start

### Prerequisites

- Python 3.11
- Node.js 24 and npm
- Compatible `llama-server` build for real model inference
- Sufficient available memory for the model and vision projector

### 1. Start the Model Server

Place the compatible MedGemma GGUF and vision projector files inside `models/`.

```bash
llama-server -m models/medgemma-4b-it_Q4_K_M.gguf --mmproj models/mmproj-medgemma-4b-it-F16.gguf --host 127.0.0.1 --port 8081
```

### 2. Start the API

From the repository root.

**Windows (PowerShell):**

```powershell
python -m venv .venv311
.\.venv311\Scripts\Activate.ps1
python -m pip install -c apps/api/requirements.lock -e "apps/api[dev]"

$env:MEDVISION_INFERENCE_BACKEND = "llamacpp_server"

python -m uvicorn medvision.api.app:create_app --factory --host 127.0.0.1 --port 8000 --workers 1
```

**Linux / macOS (bash):**

```bash
python -m venv .venv311
source .venv311/bin/activate
python -m pip install -c apps/api/requirements.lock -e "apps/api[dev]"

export MEDVISION_INFERENCE_BACKEND=llamacpp_server

python -m uvicorn medvision.api.app:create_app --factory --host 127.0.0.1 --port 8000 --workers 1
```

### 3. Start the UI

In a separate terminal:

```bash
cd apps/web
npm ci
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173).

### Mock Mode

To explore the application without model weights or llama.cpp, set the following environment variable before starting the API:

```powershell
$env:MEDVISION_INFERENCE_BACKEND = "mock"      # Windows (PowerShell)
```

```bash
export MEDVISION_INFERENCE_BACKEND=mock        # Linux / macOS
```

### Docker

A Docker Compose configuration is provided for model-free development.

```bash
docker compose up --build
```

## Model Details

| Component | Format | Size |
|---|---|---|
| MedGemma-4B-IT | GGUF Q4_K_M | ~2.5 GB |
| Vision Projector | F16 mmproj | ~0.85 GB |

- **Official model:** [google/medgemma-4b-it](https://huggingface.co/google/medgemma-4b-it)
- **Local model manifest:** [model_manifest.json](evaluation/model_manifest.json)

Model weights are not included in this repository. The manifest records local artifact checksums and sizes.

Model usage is subject to Google's applicable model terms, independently of the project source-code license.

## Testing

### Backend

```bash
pytest -c apps/api/pyproject.toml
```

### Frontend

```bash
cd apps/web
npm test -- --run
npm run build
```

### Code Quality

```bash
ruff check --config apps/api/pyproject.toml apps/api/src tests evaluation
```

## Limitations & Notes

- Designed for research and education, not clinical diagnosis.
- Multi-frame DICOM processing is limited to the first frame; full LUT sequence support is not implemented.
- Unicode and Arabic PDF rendering depends on compatible fonts.
- Hardware requirements depend on available memory and inference settings.
- The API is unauthenticated and intended for trusted local, single-user environments with one Uvicorn worker.
- Automatic report cleanup is disabled by default.

## Author

**Samah Elmenady** · Generative AI Engineer

[GitHub](https://github.com/samahelmenady) ·
[LinkedIn](https://www.linkedin.com/in/samah-elmenady-9937182a2/) ·
[Portfolio](https://samahelmenady.vercel.app/)
