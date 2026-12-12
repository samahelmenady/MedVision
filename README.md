# MedVision

**Multimodal medical image analysis workspace powered by MedGemma and `llama.cpp`, built with FastAPI and React.**

![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?logo=fastapi&logoColor=white)
![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![MedGemma 4B](https://img.shields.io/badge/Model-MedGemma--4B--IT%20(Q4__K__M)-523048)

---

## Demo


https://github.com/user-attachments/assets/5a906a57-157e-47f6-b6be-8bbf79d33846


---

## Overview

Reviewing radiographs and DICOM studies alongside clinical notes requires switching between viewers, drafting structured observations, and formatting reports manually. MedVision unifies medical image viewing, mode-specific multimodal prompting, and structured report generation in a single local-first workspace. It decodes JPEG, PNG, and DICOM studies, runs inference against a local `llama.cpp` multimodal server (`google/medgemma-4b-it`), and presents findings in an exportable report with a report-scoped follow-up chat.

---

## Key Features

- **Six Clinical Analysis Modes:** General Analysis, Detailed Findings, Differential Diagnosis, Radiology Report, Comparative Analysis (single or Current vs. Prior), and Patient-Friendly Explanation.
- **Medical Image & DICOM Processing:** Validates and decodes JPEG, PNG, and DICOM files (`pydicom`), handling modality LUT rescaling, windowing, and `MONOCHROME1` polarity inversion.
- **Multimodal Inference (`llama.cpp` + `MockBackend`):** Connects to a local `llama-server` via HTTP for `MedGemma-4B-IT` inference, with a deterministic `MockBackend` for offline UI and API testing.
- **Structured Report Viewer & Export:** Renders parsed sections with formatted Markdown, zoomable PDF-style preview, full-document modal, local history (30-day retention), and Markdown/PDF export (`fpdf2` + `uharfbuzz`).
- **Report-Scoped Follow-Up Chat:** Answers follow-up questions strictly grounded in the active report context and processed image metadata.

---

## LLM Pipeline

MedVision wraps `google/medgemma-4b-it` (quantized `Q4_K_M` GGUF weights paired with an `F16` multimodal projector `mmproj`) served over `llama-server`. Each request passes through image validation and decoding, mode-specific system prompt selection (with non-diagnostic safety guardrails), optional non-identifying clinical context injection, serialized inference (`threading.Lock`), and section parsing into Markdown and PDF-ready structures.

```mermaid
flowchart LR
    A["Image Upload (JPEG / PNG / DICOM)"] --> B["ImageService (Decode, LUT / Windowing)"]
    B --> C["PromptService (6 Mode Prompts + Clinical Context)"]
    C --> D["LlamaCppBackend (HTTP to llama-server)"]
    D --> E["MedGemma-4B-IT (GGUF Q4_K_M + mmproj F16)"]
    E --> F["ReportService (Section Parser & Local Store)"]
    F --> G["Document Viewer / PDF & MD Export / Follow-up Chat"]
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Model & Inference** | `google/medgemma-4b-it` (`Q4_K_M` GGUF + `F16` mmproj), `llama.cpp` (`llama-server`) |
| **Backend API** | Python 3.11+, FastAPI, Uvicorn, Pydantic v2, `httpx` |
| **Imaging & Export** | `pydicom`, Pillow, NumPy, `fpdf2`, `uharfbuzz` |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons |
| **Testing & Linting** | `pytest`, `ruff`, Vitest, React Testing Library |

---

## Getting Started

### Prerequisites
- **Python 3.11+**
- **Node.js 18+** and `npm`
- **`llama.cpp` (`llama-server`)** compiled with CPU or Vulkan support *(only required for live model inference; `MockBackend` runs without it)*

### 1. Model Weights
Download the `google/medgemma-4b-it` GGUF model (`Q4_K_M`) and multimodal projector (`mmproj` `F16`) and place them in a local `models/` directory:
- `models/medgemma-4b-it_Q4_K_M.gguf`
- `models/mmproj-medgemma-4b-it-F16.gguf`

> **TODO:** Add the exact Hugging Face repository link and checksums for the quantized GGUF and `mmproj` files.

### 2. Configure Environment
Copy the sanitized environment template and adjust values as needed:
```powershell
Copy-Item .env.example .env
```

### 3. Start `llama-server` (for real model inference)
Use the included PowerShell launcher (CPU or Vulkan):
```powershell
powershell -ExecutionPolicy Bypass -File scripts/start_llamacpp_server.ps1 -Runtime cpu -ModelPath <path-to-model.gguf> -MmprojPath <path-to-mmproj.gguf>
```

### 4. Start the Backend (FastAPI)
```powershell
pip install --no-deps -e apps/api
$env:PYTHONPATH = "apps/api/src"
$env:MEDVISION_INFERENCE_BACKEND = "llamacpp_server"   # or "mock" for offline demo
python -m uvicorn medvision.api.app:create_app --factory --host 127.0.0.1 --port 8000
```

### 5. Start the Frontend (React + Vite)
```bash
cd apps/web
npm install
npm run dev
```
Open `http://127.0.0.1:5173` (Vite proxies `/api` requests to `http://127.0.0.1:8000`).

---

## Project Structure

```text
├── apps/
│   ├── api/                 # FastAPI backend, DICOM/image decoding, prompts, reporting
│   └── web/                 # React + TypeScript + Vite + Tailwind workspace
├── scripts/                 # Local llama-server launch script
├── tests/                   # Backend pytest unit and FastAPI integration suite
├── evaluation/              # Placeholder for future model evaluation scripts
└── assets/                  # Project branding assets
```

---

## Limitations & Disclaimer

- **Educational & Research Use Only:** MedVision is a research prototype and is **not** clinically validated. It is **not** a medical diagnostic tool and must never be used for clinical diagnosis, treatment decisions, or with identifiable patient data (PHI).
- **Human Review Required:** All AI-generated observations and structured reports must be reviewed by a qualified healthcare professional.
- **No Formal Evaluation Yet:** `evaluation/` is currently empty; quantitative clinical accuracy benchmarks and fine-tuning have not been conducted. *(TODO: Add evaluation protocol and benchmark results.)*

---

## Author

**Samah Elmenady** | Generative AI Engineer

[GitHub](https://github.com/samahelmenady) |
[LinkedIn](https://linkedin.com/in/samah-elmenady) |
[Portfolio](https://samahelmenady.vercel.app) |
[Email](mailto:samahelmenady@gmail.com)
