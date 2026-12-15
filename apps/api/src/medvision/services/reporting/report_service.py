"""Report persistence, UUID/path containment, history listing, deletion, and retention cleanup."""

from __future__ import annotations

import os
import shutil
import tempfile
import threading
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

from medvision.core.config import MedVisionSettings
from medvision.core.exceptions import MedVisionError, ReportNotFoundError, ValidationError
from medvision.core.logging import get_logger
from medvision.schemas.analysis import (
    ClinicalContext,
    ComparisonMetadata,
    ImageMetadata,
    StructuredSections,
)
from medvision.schemas.common import AnalysisType, BackendType
from medvision.schemas.report import ReportSummary, StoredReport
from medvision.services.reporting.markdown_renderer import render_markdown
from medvision.services.reporting.pdf_exporter import PdfExporter
from medvision.services.reporting.report_parser import (
    detect_truncation,
    extract_structured_sections,
    parse_sections,
)

logger = get_logger(__name__)


class ReportService:
    """Persists, retrieves, lists, deletes, and exports structured medical analysis reports."""

    def __init__(
        self,
        settings: MedVisionSettings,
        *,
        pdf_exporter: PdfExporter | None = None,
    ) -> None:
        self._settings = settings
        self._report_dir = Path(settings.report_dir)
        self._report_dir.mkdir(parents=True, exist_ok=True)
        self._pdf_exporter = pdf_exporter or PdfExporter(settings)
        self._store_lock = threading.RLock()
        self._bundle_locks_guard = threading.Lock()
        self._bundle_locks: dict[str, threading.RLock] = {}

    def bundle_lock(self, report_id: str) -> threading.RLock:
        """Return a process-local reentrant lock coordinating operations for one report bundle."""
        key = report_id.lower()
        with self._bundle_locks_guard:
            lock = self._bundle_locks.get(key)
            if lock is None:
                lock = threading.RLock()
                self._bundle_locks[key] = lock
            return lock

    def resolve_bundle_dir(self, report_id: str) -> Path:
        """Public storage-boundary helper validating canonical UUID and path containment."""
        return self._validate_and_resolve_bundle(report_id)

    @staticmethod
    def atomic_write_text(target_path: Path, content: str) -> None:
        """Atomically write UTF-8 text via temp file + fsync + os.replace."""
        target_path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(
            dir=str(target_path.parent),
            prefix=f".{target_path.name}.",
            suffix=".tmp",
        )
        tmp_path = Path(tmp_name)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_path, target_path)
        except Exception:
            tmp_path.unlink(missing_ok=True)
            raise

    def create_and_save(
        self,
        *,
        analysis_id: str,
        raw_text: str,
        query: str,
        analysis_type: AnalysisType,
        backend_used: BackendType,
        model_id: str,
        image_metadata: ImageMetadata,
        clinical_context: ClinicalContext | None = None,
        comparison_metadata: ComparisonMetadata | None = None,
        finish_reason: str = "stop",
    ) -> StoredReport:
        """Parse sections cleanly (no invented fields), detect truncation, persist JSON/MD."""
        report_id = str(uuid.uuid4())
        created_at = datetime.now(UTC)
        cleaned_text = raw_text.strip()
        sections = parse_sections(cleaned_text)
        structured = extract_structured_sections(sections)
        truncated, warnings = detect_truncation(cleaned_text, finish_reason)

        markdown = render_markdown(
            report_id=report_id,
            created_at=created_at,
            model_id=model_id,
            backend_used=backend_used,
            analysis_type=analysis_type,
            query=query,
            clinical_context=clinical_context,
            image_metadata=image_metadata,
            comparison_metadata=comparison_metadata,
            sections=sections,
            raw_text=cleaned_text,
            truncated=truncated,
            warnings=warnings,
            disclaimer=self._settings.medical_disclaimer,
        )

        report = StoredReport(
            report_id=report_id,
            analysis_id=analysis_id,
            created_at=created_at,
            model_id=model_id,
            backend_used=backend_used,
            analysis_type=analysis_type,
            query=query,
            clinical_context=clinical_context,
            image_metadata=image_metadata,
            comparison_metadata=comparison_metadata,
            sections=sections,
            structured_sections=structured,
            raw_text=cleaned_text,
            markdown=markdown,
            truncated=truncated,
            warnings=warnings,
            disclaimer=self._settings.medical_disclaimer,
        )

        bundle_dir = self._bundle_dir(report_id)
        with self._store_lock, self.bundle_lock(report_id):
            bundle_dir.mkdir(parents=True, exist_ok=True)
            self.atomic_write_text(bundle_dir / "report.json", report.model_dump_json(indent=2))
            self.atomic_write_text(bundle_dir / "report.md", report.markdown)
            if self._settings.auto_cleanup_reports:
                self.enforce_retention_policy()
        logger.info("Persisted report '%s'", report_id)
        return report

    def get_report(self, report_id: str) -> StoredReport:
        """Load a persisted report by ID after strict UUID and path-containment validation."""
        bundle_dir = self._validate_and_resolve_bundle(report_id)
        with self.bundle_lock(report_id):
            json_path = bundle_dir / "report.json"
            if not json_path.exists():
                raise ReportNotFoundError(
                    f"Report '{report_id}' was not found.",
                    details={"report_id": report_id},
                )
            try:
                return StoredReport.model_validate_json(json_path.read_text(encoding="utf-8"))
            except Exception as exc:  # noqa: BLE001
                logger.warning(
                    "Unreadable stored report bundle '%s' (type=%s)",
                    report_id,
                    type(exc).__name__,
                )
                raise MedVisionError(
                    "Stored report data is unreadable or corrupted.",
                    details={"report_id": report_id},
                ) from exc

    def _list_all_reports(self) -> list[ReportSummary]:
        """Collect all readable report summaries sorted newest-first without truncation."""
        summaries: list[ReportSummary] = []

        with self._store_lock:
            if not self._report_dir.exists():
                return summaries

            for child in self._report_dir.iterdir():
                if not child.is_dir():
                    continue
                try:
                    parsed = uuid.UUID(child.name)
                except ValueError:
                    continue
                if str(parsed) != child.name.lower():
                    continue
                json_path = child / "report.json"
                if not json_path.exists():
                    continue
                try:
                    with self.bundle_lock(child.name):
                        if not json_path.exists():
                            continue
                        raw_json = json_path.read_text(encoding="utf-8")
                    report = StoredReport.model_validate_json(raw_json)
                except Exception as exc:  # noqa: BLE001
                    logger.warning(
                        "Skipping unreadable report bundle '%s' (type=%s)",
                        child.name,
                        type(exc).__name__,
                    )
                    continue

                snippet = (
                    report.structured_sections.impression
                    or report.structured_sections.findings
                    or report.sections.get("Summary")
                    or report.raw_text
                ).strip()
                if len(snippet) > 160:
                    snippet = snippet[:157].rstrip() + "..."

                summaries.append(
                    ReportSummary(
                        report_id=report.report_id,
                        created_at=report.created_at,
                        analysis_type=report.analysis_type,
                        backend_used=report.backend_used,
                        model_id=report.model_id,
                        filename=report.image_metadata.filename,
                        image_format=report.image_metadata.format,
                        modality=report.image_metadata.modality,
                        is_comparison=report.comparison_metadata is not None,
                        truncated=report.truncated,
                        summary=snippet,
                    )
                )

        summaries.sort(key=lambda item: item.created_at, reverse=True)
        return summaries

    def list_reports(self, *, limit: int | None = None) -> list[ReportSummary]:
        """List stored reports sorted newest-first without exposing raw clinical queries."""
        max_items = limit or self._settings.max_stored_reports
        return self._list_all_reports()[:max_items]

    def delete_report(self, report_id: str) -> None:
        """Delete a stored report bundle (JSON, Markdown, PDF, and chat history)."""
        bundle_dir = self._validate_and_resolve_bundle(report_id)
        with self._store_lock, self.bundle_lock(report_id):
            if not bundle_dir.exists() or not (bundle_dir / "report.json").exists():
                raise ReportNotFoundError(
                    f"Report '{report_id}' was not found.",
                    details={"report_id": report_id},
                )
            shutil.rmtree(bundle_dir)
        logger.info("Deleted report bundle '%s'", report_id)

    def cleanup_expired_reports(self, *, now: datetime | None = None) -> int:
        """Apply local retention policy by removing reports older than retention days."""
        ref_now = now or datetime.now(UTC)
        cutoff = ref_now - timedelta(days=self._settings.report_retention_days)
        removed = 0
        with self._store_lock:
            for item in self._list_all_reports():
                if item.created_at < cutoff:
                    self.delete_report(item.report_id)
                    removed += 1
        return removed

    def enforce_retention_policy(self, *, now: datetime | None = None) -> int:
        """Remove expired reports and prune oldest entries exceeding max_stored_reports."""
        with self._store_lock:
            removed = self.cleanup_expired_reports(now=now)
            remaining = self._list_all_reports()
            overflow = remaining[self._settings.max_stored_reports :]
            for item in overflow:
                self.delete_report(item.report_id)
                removed += 1
        return removed

    def get_or_export_markdown(self, report_id: str) -> Path:
        """Return cached Markdown path without creating duplicate files."""
        with self.bundle_lock(report_id):
            report = self.get_report(report_id)
            md_path = self._bundle_dir(report.report_id) / "report.md"
            if not md_path.exists():
                self.atomic_write_text(md_path, report.markdown)
            return md_path

    def get_or_export_pdf(self, report_id: str) -> Path:
        """Return cached PDF path, rendering with Unicode/Arabic TTF support if absent."""
        with self.bundle_lock(report_id):
            report = self.get_report(report_id)
            pdf_path = self._bundle_dir(report.report_id) / "report.pdf"
            if pdf_path.exists():
                return pdf_path

            return self._pdf_exporter.export_pdf(report, pdf_path)

    # Compatibility static wrappers delegating to modular reporting helpers
    @staticmethod
    def parse_sections(text: str) -> dict[str, str]:
        return parse_sections(text)

    @staticmethod
    def extract_structured_sections(sections: dict[str, str]) -> StructuredSections:
        return extract_structured_sections(sections)

    @staticmethod
    def detect_truncation(text: str, finish_reason: str) -> tuple[bool, list[str]]:
        return detect_truncation(text, finish_reason)

    @staticmethod
    def render_markdown(**kwargs) -> str:  # noqa: ANN003
        return render_markdown(**kwargs)

    def _bundle_dir(self, report_id: str) -> Path:
        return self._report_dir / report_id

    def _validate_and_resolve_bundle(self, report_id: str) -> Path:
        try:
            parsed = uuid.UUID(report_id)
        except ValueError as exc:
            raise ValidationError(
                "Invalid report_id format; expected UUID.",
                details={"report_id": report_id},
            ) from exc

        normalized_id = str(parsed)
        if normalized_id != report_id.lower():
            raise ValidationError(
                "Invalid report_id format; expected canonical UUID.",
                details={"report_id": report_id},
            )

        resolved = (self._report_dir / normalized_id).resolve()
        root_resolved = self._report_dir.resolve()
        if root_resolved not in resolved.parents:
            raise ValidationError("Invalid report path.", details={"report_id": report_id})
        return resolved
