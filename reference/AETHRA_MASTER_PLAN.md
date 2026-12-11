# AETHRA — Master Engineering Roadmap & Agent Execution Contract

> **Status:** Planning approved. **Only Phase 1 is authorized to begin.**  
> **Project:** AETHRA (working name; formerly MedRAX)  
> **Objective:** Rebuild the existing Gradio + Transformers MedGemma prototype into an auditable, portfolio-quality, full-stack multimodal medical-image analysis platform with React, FastAPI, llama.cpp, testing, evaluation, and reproducible deployment.

## 0. Read this first — binding rules for Antigravity

This file is the **project reference and execution contract**, not the public product README. Place and maintain it at `reference/README.md` inside the repository. The public root `README.md` will be rewritten **only in Phase 8**, after verifying the actual implementation.

**Critical rules:**

1. **Work on one phase at a time.** Begin with **Phase 1 only**. Do not begin Phase 2, or implement features from later phases, without explicit user approval following the Phase 1 review. Repeat that gate after every phase.
2. **Audit before editing.** Inspect the current files, branches, remotes, Git status, and relevant repository history. Use the previous codebase audit as a *hypothesis list*, and verify each claim in the actual checked-out code. Do not assume README claims are true.
3. **Protect existing work.** Do not reset, overwrite, rebase, clean, delete, force-push, or replace uncommitted user changes. Before branch creation or modification, inspect Git status and report any risk. Do not change the remote, rename the repository, or push without specific permission.
4. **Secrets first.** A previous audit reported an actual `HF_TOKEN` in `.env`. **Do not print, copy, commit, or include its value in any report.** Instruct the owner to revoke/rotate the exposed token immediately; the agent cannot revoke it itself. Check tracking/ignore rules safely. Do not add `.env` to Git or make a new public example with real values. If a secret appears committed in Git history, report it privately without showing the secret and request an approved remediation plan.
5. **Medical safety:** Educational/research use only. Do not describe this system as clinically validated, diagnostic, or suitable for medical decisions. Do not use real patient images or identifiable health data as test fixtures. Avoid retaining sensitive uploads by default.
6. **No invented capabilities or metrics.** A feature is complete only when code, tests, and real evidence support it. Mark uncertain items `NOT VERIFIED`. Never invent model accuracy, benchmark scores, working endpoints, or deployment success.
7. **No feature creep.** Prefer minimal, maintainable architecture and incremental migration. Avoid adding frameworks/services for appearance alone. Keep the existing system usable until a replacement path has been tested.
8. **No expensive execution without permission.** Do not download MedGemma/GGUF weights, invoke gated model access, run large inference/evaluation jobs, incur cloud costs, install system-wide software, provision cloud resources, or publish artifacts without explicit approval.
9. **Engineering hygiene.** Use clear module boundaries, type hints, input validation, structured error handling, safe logs, pinned or reproducible dependency management, and automated tests where relevant. Avoid arbitrary performance claims.
10. **End-of-phase hold:** After implementing the currently approved phase, **STOP**. Give a detailed review in chat and wait for the owner and ChatGPT to review it. Do not proceed even if a later phase seems easy or related.

## 1. Context: what we know from the preliminary audit

Previous Antigravity inspection **reported** the following. Reconfirm these against the current checkout before acting:

- Current app is a **Gradio** application backed by `google/medgemma-4b-it` via **Hugging Face Transformers**, rather than the React/FastAPI/RAG architecture described in the existing root README.
- Relevant modules include `app.py`, `config.py`, `services/image_loader.py`, `services/model_manager.py`, `services/inference.py`, `models/report_generator.py`, and `ui/interface.py`.
- Image formats include JPEG/PNG/DICOM. Existing output includes Markdown/PDF reports and six prompt-based analysis modes.
- Potential serious DICOM correctness bugs involve RGB multi-dimensional arrays, MONOCHROME1, and rescale/windowing handling.
- Other reported issues: slow CPU inference, outputs truncated by token limits, missing test suite/evaluation, Unicode/PDF failures, misleading comparison mode (one image), missing inference concurrency guard, repeated report saves, and stale README claims.
- `llama.cpp` multimodal integration is a **planned capability, not yet proven in this codebase**. Validate actual compatibility of the selected MedGemma checkpoint, GGUF model, vision projector (`mmproj`), image prompt format, and target machine before committing to that runtime.
- Prior report mentioned a sensitive `.env` token. **Never disclose it.**

This reference is a **plan**, not a statement that any proposed feature already works.

## 2. Product vision and scope

AETHRA should let a user upload a supported medical image, optionally provide context, choose an analysis mode, observe analysis progress, and receive a **clearly labeled AI-generated, non-diagnostic** description with structured findings and an exportable report.

**Target stack (subject to feasibility testing):**

| Layer | Intended technology | Responsibility |
|---|---|---|
| UI | React + TypeScript + Vite + Tailwind CSS | Upload, preview, analysis controls, results, error/progress states |
| API | FastAPI + Pydantic | Validation, API contracts, request orchestration, report endpoints |
| Image processing | Python + Pillow + pydicom | Correct, testable JPEG/PNG/DICOM decoding and preprocessing |
| Inference | `llama-server` (`llama.cpp`) with supported MedGemma GGUF + `mmproj` | Local/remote multimodal inference through a bounded HTTP adapter |
| Fallback/reference | Existing Transformers backend | A/B quality comparison, regression checking, fall-back if llama.cpp is unsupported |
| Quality | pytest, frontend tests, linting, GitHub Actions | Unit/integration/API/UI tests and CI |
| Model evaluation | Reproducible evaluation scripts + documented datasets | Image-grounded quality metrics, hallucination checks, latency, RAM/VRAM |
| Deployment | Docker / Compose, optionally cloud later | Reproducible environment and configuration |

**Out of scope unless explicitly approved:** Production clinical use, autonomous diagnosis, patient records/accounts, hospital integration, always-on paid GPU infrastructure, RAG, claims of regulatory approval, or a complex distributed microservice platform.

### Target high-level flow

```mermaid
flowchart LR
  U[User] --> R[React + TypeScript]
  R --> API[FastAPI]
  API --> V[Upload validation and DICOM/Image processing]
  V --> P[Analysis pipeline + prompt service]
  P --> B[Inference backend interface]
  B --> L[llama-server + MedGemma GGUF + mmproj]
  B -. reference mode .-> T[Transformers MedGemma]
  L --> P
  T --> P
  P --> S[Structured non-diagnostic findings]
  S --> API
  API --> R
  S --> X[Markdown / PDF exports]
```

**Architecture principle:** The API and application pipeline must not depend on Gradio or React; the inference engine is replaceable behind a narrow interface. Implement only what the current phase needs.

## 3. Phase-by-phase roadmap and gates

### Phase 1 — Security, baseline, architecture, and migration foundation **[AUTHORIZED NOW]**

**Goal:** Prepare a safe, reviewable migration without breaking the existing prototype. This is a **foundation** phase, *not* an implementation of the new product.

**Required work:**

1. Review actual Git state, current local changes, branches, and remote. Do not assume the branch is clean. Propose a safe `dev/aethra-v2` branch; create it **only if doing so preserves all current work**. Otherwise stop and request a decision.
2. Review secret handling without displaying values; ensure `.env`, caches, model weights, generated reports, and private uploads are ignored appropriately. Provide a clear manual token-revocation/rotation notice. Create a safe placeholder `.env.example` only if approved by repository state and free of real secrets.
3. Produce a verified current-state inventory: file tree, true entry points, implemented features, broken/misleading docs, dependencies, critical safety problems, and baseline runnable/testable path. No model downloads.
4. Propose the minimal target architecture, dependency boundaries, migration map from old modules to new modules, and concrete API design (`POST /api/v1/analyses`, health endpoint, report export; streaming approach as a later phase). Treat these as **proposals**, not implemented endpoints.
5. Prepare a scoped project folder scaffold only where needed and safe, with clear placeholders. Keep old code intact and operational. **Do not implement FastAPI endpoints, React UI, llama.cpp integration, or a new root README in this phase.**
6. Identify and prioritize critical DICOM/PDF correctness issues for Phase 2, including test cases that must pass. Do not claim fixes yet.
7. Record environment prerequisites, model licensing/gated access considerations, Windows/WSL or GPU constraints, and unknowns that affect llama.cpp feasibility. Do not install or run heavyweight workloads.

**Phase 1 acceptance criteria:**

- Current files, user edits, and Git history preserved; branch state is explained.
- Secrets not revealed or committed; owner is explicitly told to rotate any exposed token.
- Verified source-vs-README inventory with file references, a proposed tree, migration plan, API contracts, and architecture diagram are delivered.
- All changes (if any) limited to Phase 1 scope; no claims that new app layers work.
- Lightweight safe checks are reported accurately, or explicitly marked not run and why.
- Agent gives a review and **stops for approval**.

### Phase 2 — FastAPI backend and medically correct image pipeline

**Start only after Phase 1 review approval.**

- Implement independent FastAPI app with typed schemas, validation, exception mapping, health checks, CORS configuration, file-size/type/limits, and documented OpenAPI.
- Extract reusable analysis orchestration from the Gradio handler; add a mock inference backend for offline tests.
- Fix and test DICOM frame/channel handling, MONOCHROME1 inversion, modality rescale, windowing, corruption handling, and image metadata. Reject unsafe inputs and excessive uploads.
- Add a structured analysis response and reliable Markdown/PDF export with Unicode/Arabic support; no duplicated report saves.
- Write unit and API integration tests, using only synthetic/non-patient images by default.

**Acceptance:** Endpoints work with a mock backend; synthetic JPEG/PNG/DICOM fixtures pass; PDF export supports Unicode; deterministic API tests pass; limitations are explicit.

### Phase 3 — MedGemma with llama.cpp and dual-backend inference

**Start only after Phase 2 review approval.**

- Confirm exact model and license/access requirements, GGUF conversion/availability, `mmproj` compatibility, vision prompt support, expected VRAM/RAM, and supported llama.cpp build/version **before** downloads.
- Use an inference adapter with at least `LlamaCppBackend` (`llama-server` HTTP) and a retained reference `TransformersBackend` where feasible.
- Support image-bearing requests, robust request timeouts, health checks, generation settings, bounded concurrency, and safe server connection configuration.
- Validate actual vision output with approved sample inputs; measure latency, tokens/s, memory, and failure cases, without claiming clinical correctness.
- If compatibility fails, document blockers and provide an approved fallback rather than shipping a text-only model under a medical-vision label.

**Acceptance:** Verified end-to-end image analysis (not text only), documented exact model/runtime versions, recoverable errors, reproducible setup, and initial measured benchmarks. No unwarranted 'seconds instead of minutes' promise.

### Phase 4 — React frontend and UX

**Start only after Phase 3 review approval.**

- Implement React + TypeScript + Vite + Tailwind UI with accessible/responsive image-upload workspace.
- Provide preview, file validation feedback, mode selection, optional context, analysis progress, structured results, clear failures, and report downloads.
- Connect to actual FastAPI contracts; avoid mock results in production UI. If using placeholders, mark them plainly.
- Add front-end component tests and at least one API-integrated happy-path test; include prominent educational/research-only and AI-uncertainty notices.

**Acceptance:** User can upload an approved test image, initiate a real backend request, see result and errors, and export a report; core UI tests pass.

### Phase 5 — Advanced AI experience and correctness

**Start only after Phase 4 review approval.**

- Review the six current analysis modes and make UI promises match actual model behavior.
- Add optional clinical context without fabricating unavailable patient details.
- Introduce follow-up questions with bounded context only after confirming model support, privacy rules, and safe prompt behavior.
- Implement true two-image comparison only if the runtime and prompt pipeline actually support it; otherwise remove/hide the misleading mode.
- Improve DICOM viewing and window presets if genuinely supported and testable.
- Add structured-report checks, truncation detection, safe uncertainty messaging, and graceful fallbacks.

**Acceptance:** Each visible feature has an integration test and a truthful user-facing description; unsupported features are disabled rather than simulated.

### Phase 6 — Comprehensive testing and model evaluation

**Start only after Phase 5 review approval.**

- Expand pytest coverage for preprocessing, DICOM corner cases, API, model adapter mocks, report generation, and failure paths; add frontend tests and CI.
- Create a reproducible evaluation protocol with documented dataset licensing/access, sample selection, label definitions, prompts, decoding settings, image normalization, and metrics.
- Where justified, evaluate image-grounded findings, false negatives, hallucinations, report completeness, invalid outputs, and specialized radiology metrics (e.g., CheXbert/RadGraph) with careful interpretation.
- Benchmark real runtime performance across available Transformers/GGUF quantization levels, logging latency, tokens/s, and RAM/VRAM under equivalent conditions.
- Separate **software correctness**, **model benchmark findings**, and **clinical validation**. The latter cannot be claimed without a suitable independent process.

**Acceptance:** Tests and evaluations are reproducible; datasets/limitations disclosed; tables contain only measured numbers and methodology; failed cases documented.

### Phase 7 — Deployment, security, and reliability

**Start only after Phase 6 review approval.**

- Build safe Docker/Compose setup separating web/API/model runner where useful, with repeatable versions and resource notes.
- Add env configuration, secrets guidance, health checks, startup/readiness behavior, request limits, model caching plan, logs without sensitive data, and clean shutdown.
- Verify local deployment with mock backend first, then approved model runtime. Optional cloud deployment requires explicit cost/credential authorization.
- Review dependency, container, and upload security. Ensure CI/build instructions correspond to reality.

**Acceptance:** Another developer can follow documented local steps and reproduce the supported deployment mode; security limitations and hardware constraints are disclosed.

### Phase 8 — Documentation, GitHub release, and CV evidence

**Start only after Phase 7 review approval.**

- Replace the **root public `README.md`** with accurate project description, real screenshots/demo, verified architecture, actual supported features, install steps, API usage, data/model requirements, limitations, and safety notices.
- Publish factual model evaluation tables and benchmark method, no invented results.
- Add contributing/development guidance, sanitized config examples, release notes/changelog, and a polished project description for CV/portfolio.
- Request approval before commits to main, renaming repo, pushing, tagging releases, or public deployment.

**Acceptance:** README matches tested implementation; screenshots are genuine; setup is reproducible; every CV claim is supportable by artifacts.

## 4. Mandatory review protocol after **every** phase

The agent must end each authorized phase with a structured report **in the chat** (do not silently proceed), containing:

1. **Phase and status:** `COMPLETED`, `PARTIALLY COMPLETED`, or `BLOCKED` with reasons.
2. **Before/after summary:** What changed and why; what was intentionally deferred.
3. **Changed-files table:** Paths, change type (added/modified/deleted), purpose. Highlight any deletion and why it was necessary.
4. **Architecture / behavior evidence:** Key file references and, where useful, a Mermaid diagram or API contract excerpts.
5. **Validation evidence:** Exact commands executed and actual pass/fail results; any commands not run and why. Never say 'all tests pass' without execution evidence.
6. **Safety/security notes:** Secret handling, patient-data exposure risk, new dependencies, external calls, and known limitations. Never include secrets.
7. **Risks and regression checklist:** What may have broken, what was verified, and what remains unknown.
8. **Git state:** Current branch, `git status --short`, changed-file summary, and whether any commit/push was made (default: **no push**).
9. **User review checklist:** Short manual checks the owner and ChatGPT can perform independently.
10. **Next phase proposal only:** Exact intended scope of the next phase, dependencies, and questions requiring approval. **No next-phase implementation.**

End with the exact line:

> **PHASE GATE: STOPPED — Awaiting explicit user approval to proceed to the next phase.**

If a critical secret or destructive migration risk is found, **stop immediately**, report the issue without exposing sensitive values, and ask for a decision before touching affected files.

## 5. Definition of Done (applies to every phase)

A phase is only done when its agreed deliverables exist, newly introduced behavior has appropriate tests, safe checks have passed or failures are transparently reported, no real credentials or patient data are committed, Git status is understood, and the owner has reviewed the handoff. If any acceptance criterion is unmet, label it **PARTIALLY COMPLETED**, not completed.

## 6. Immediate instruction for Antigravity

**Execute Phase 1 only.** First show the owner a brief verified baseline and safe implementation plan. Then perform only approved, reversible Phase 1 changes. Do not rewrite the root README, create the React/FastAPI app, download GGUF weights, run heavy inference, or begin Phase 2. At the end, return the mandatory Phase 1 review report, then stop and await the user's explicit approval.
