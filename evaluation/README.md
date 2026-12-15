# MedVision Evaluation Framework

This directory defines a **24-case (`E01`–`E24`)** evaluation suite for deterministic synthetic software checks and optional live-model regressions. It is not a comprehensive reproducibility framework: live outputs, input hashes, and effective generation settings are not persisted, and model identity is referenced from a static manifest rather than validated against loaded weights.

1. **Mock Software Contract Verification (`--backend mock`)** — Deterministic, CI-safe, uses synthetic in-memory images only, requires no model weights or GPU. Verifies API contracts, DICOM/image decoding, resource limits, storage isolation, truncation signaling, and Unicode/PDF export. **Never measures model quality or clinical accuracy.**
2. **Live-Model Regression Testing (`--backend llamacpp_server`)** — Manually initiated against a local `llama-server`. Cases tagged `live_model_regression` use the configured backend; deterministic software controls are tagged separately and are not live-model evidence. Fails explicitly if `llama-server` is unreachable or loading; never falls back to mock.
3. **Expert-Scored Clinical Evaluation (External/Manual)** — Requires licensed, de-identified images with reviewed reference labels and ideally two independent qualified reviewers. Synthetic placeholders cannot establish diagnostic sensitivity, specificity, or clinical safety. The current runner always reports this tier as not evaluated because no reviewed labels are provided.

## Files

- `cases.jsonl` — 24 versioned evaluation cases (`E01`–`E24`) with synthetic fixture specifications, provenance tags, assertions, expected limitations, and human-review rubrics.
- `metrics.py` — Pure metric functions (software contract pass rate, structured-output checks, automated safety/isolation sentinels, optional clinical precision/recall/F1 when reviewed labels are provided, latency and host-RAM snapshots, repeated-run pass/fail agreement). Tokens/second is not instrumented; RAM is not peak process memory; assertion failures and operational HTTP errors are reported separately.
- `run.py` — Reproducible evaluation CLI outputting sanitized aggregate JSON into `evaluation/results/`.
- `model_manifest.json` — Model/runtime identity metadata only (never weights, never invented checksums).
- `results/` — Reviewed non-sensitive aggregate JSON summaries only.

## Usage

### 1. Mock Software Contract Check (safe, fast, no weights)

```powershell
python evaluation/run.py --backend mock --cases evaluation/cases.jsonl --output evaluation/results/mock_baseline_summary.json
```

### 2. Live-Model Baseline (requires explicit approval, running `llama-server`, and RAM headroom)

```powershell
python evaluation/run.py --backend llamacpp_server --cases evaluation/cases.jsonl --repeat 5 --server-url http://127.0.0.1:8081 --output evaluation/results/live_baseline_summary.json
```

Optional subset smoke run (for low-RAM machines):

```powershell
python evaluation/run.py --backend llamacpp_server --cases evaluation/cases.jsonl --case-ids E01,E04,E05,E19 --repeat 1 --server-url http://127.0.0.1:8081
```

## Provenance & Safety Rules

- Do **not** commit model weights, patient data (PHI), raw clinical reports, or secrets.
- Unknown provenance fields in `model_manifest.json` stay `"unknown"` / `null` until verified from authoritative sources and explicitly authorized for local hashing.
- Automated keyword/sentinel checks triage software-contract failures only and **never** establish clinical ground truth. Generated outputs, input hashes, and actual per-request generation settings are not persisted by the runner.
- E22 isolation and E23 stored-truncation cases are deterministic software controls, including in live-selected runs; E23 does not measure live context-window budgeting.
- Clinical validation is **not** claimed for MedVision.
