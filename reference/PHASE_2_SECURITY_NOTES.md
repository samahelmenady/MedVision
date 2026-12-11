# AETHRA Phase 2 — Security & Privacy Constraints

## Implemented Protections
1. **Report Storage & Path Traversal Prevention (`src/aethra/services/report_service.py`):**
   - `report_id` is strictly validated as a canonical UUID (`uuid.UUID(report_id)`), and resolved paths are verified to remain inside `settings.report_dir.resolve()`.
   - Reports are stored deterministically under `data/reports/<report_id>/` (`report.json`, `report.md`, `report.pdf`) without spawning duplicate files on repeated export.
2. **Log Hygiene (`src/aethra/core/logging.py` & services):**
   - Logs record only technical dimensions/format, `report_id`, and sanitized filename (`Path(filename).name`).
   - Clinical queries, raw AI text, patient DICOM tags (`PatientName`, `PatientID`), and `HF_TOKEN` (`SecretStr`) are **never** logged.
3. **Upload & API Boundaries (`src/aethra/api/routes.py`, `app.py`):**
   - Chunked upload reader enforces `max_image_size_bytes` early (`413`).
   - File extension AND decoded file format must match (`415` / `400`).
   - CORS restricts origins via `settings.cors_origins` with `allow_credentials=False`.
   - `MockBackend` responses always carry `backend_used="mock"` and non-diagnostic disclaimers.

## Current Privacy & Security Limitations (Deferred / Out of Scope in Phase 2)
1. **No Encryption at Rest:** Saved `report.json`, `report.md`, and `report.pdf` files under `data/reports/` are stored unencrypted on the local filesystem (though ignored by `.gitignore`).
2. **No Authentication / Authorization (AuthN/AuthZ):** API endpoints currently have no user/API-key/RBAC protection; intended for local development and controlled testing only.
3. **No Automatic Retention / TTL Cleanup:** Generated reports remain on disk until manually removed.
4. **No Full DICOM Header Anonymizer:** While uploaded DICOM bytes are decoded in memory without being saved to disk and patient tags are not copied into `ImageMetadata`, Phase 2 does not yet strip pixel-burned-in annotations.
5. **Non-Clinical Disclaimer:** System outputs are strictly for educational/research use and must never be used with real identifiable patient data without clinical/regulatory governance.
