# AETHRA Test Suite (Phase 2+ Placeholder)

Automated tests are **not yet implemented** in Phase 1.

Planned starting in **Phase 2**:
- `tests/unit/`: DICOM decoding (`MONOCHROME1`, RGB DICOM, multi-frame, `RescaleSlope`/`RescaleIntercept`, windowing), image preprocessing, report section parsing, Unicode/Arabic PDF export, settings parsing.
- `tests/integration/`: FastAPI endpoint tests using a deterministic `MockInferenceBackend` and synthetic non-patient image fixtures only.
