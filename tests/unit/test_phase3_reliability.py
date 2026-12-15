"""Targeted regression tests for Phase 3 reliability, bounds, atomicity, retention, and redaction."""

from __future__ import annotations

import asyncio
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from io import BytesIO
from unittest.mock import patch

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pydicom.dataset import FileDataset, FileMetaDataset
from pydicom.uid import ExplicitVRLittleEndian, SecondaryCaptureImageStorage, generate_uid

from medvision.api.app import create_app
from medvision.backends.base import (
    BackendHealth,
    ChatInferenceRequest,
    ComparisonInferenceRequest,
    InferenceBackend,
    InferenceRequest,
    InferenceResult,
)
from medvision.backends.llamacpp import LlamaCppBackend
from medvision.backends.mock import MockBackend
from medvision.core.exceptions import (
    InferenceExecutionError,
    MedVisionError,
    PayloadTooLargeError,
    ReportNotFoundError,
)
from medvision.schemas.analysis import ImageMetadata
from medvision.schemas.common import AnalysisType, BackendType
from medvision.services.chat_service import ChatService
from medvision.services.image_service import ImageService
from medvision.services.imaging import dicom_decoder
from medvision.services.pipeline import AnalysisPipeline
from medvision.services.prompt_service import PromptService
from medvision.services.reporting import ReportService
from tests.conftest import make_png_bytes


class _BlockingBackend(InferenceBackend):
    def __init__(self, *, entered: threading.Event, release: threading.Event) -> None:
        self._entered = entered
        self._release = release

    @property
    def backend_type(self) -> BackendType:
        return BackendType.MOCK

    @property
    def model_id(self) -> str:
        return "blocking-mock"

    def is_ready(self) -> bool:
        return True

    def health(self) -> BackendHealth:
        return BackendHealth(type=BackendType.MOCK, ready=True, model_id=self.model_id)

    def generate(self, request: InferenceRequest) -> InferenceResult:
        self._entered.set()
        self._release.wait(timeout=5.0)
        return InferenceResult(
            text="FINDINGS:\nSynthetic blocked check complete.",
            backend_type=BackendType.MOCK,
            model_id=self.model_id,
        )

    def generate_comparison(self, request: ComparisonInferenceRequest) -> InferenceResult:
        return self.generate(None)  # type: ignore[arg-type]

    def generate_chat(self, request: ChatInferenceRequest) -> InferenceResult:
        self._entered.set()
        self._release.wait(timeout=5.0)
        return InferenceResult(
            text=f"Reply to: {request.user_message}",
            backend_type=BackendType.MOCK,
            model_id=self.model_id,
        )


def _sample_meta(name: str = "sample.png") -> ImageMetadata:
    return ImageMetadata(
        filename=name,
        format="PNG",
        width=32,
        height=24,
        original_width=32,
        original_height=24,
        mode="RGB",
    )


def _make_dicom_header_only_bomb(*, rows: int, cols: int, num_frames: int = 1) -> bytes:
    """Create a small DICOM whose metadata declares huge dimensions without allocating them."""
    fm = FileMetaDataset()
    fm.MediaStorageSOPClassUID = SecondaryCaptureImageStorage
    fm.MediaStorageSOPInstanceUID = generate_uid()
    fm.ImplementationClassUID = generate_uid()
    fm.TransferSyntaxUID = ExplicitVRLittleEndian

    ds = FileDataset("bomb.dcm", {}, file_meta=fm, preamble=b"\x00" * 128)
    ds.SOPClassUID = fm.MediaStorageSOPClassUID
    ds.SOPInstanceUID = fm.MediaStorageSOPInstanceUID
    ds.Modality = "CR"
    ds.PhotometricInterpretation = "MONOCHROME2"
    ds.SamplesPerPixel = 1
    ds.Rows = rows
    ds.Columns = cols
    ds.BitsAllocated = 16
    ds.BitsStored = 16
    ds.HighBit = 15
    ds.PixelRepresentation = 0
    if num_frames > 1:
        ds.NumberOfFrames = str(num_frames)
    # Tiny placeholder pixel data so the test fixture itself stays < 1 KB.
    ds.PixelData = b"\x00\x00" * 16

    buf = BytesIO()
    ds.save_as(buf, enforce_file_format=True)
    return buf.getvalue()


def test_health_stays_responsive_during_blocked_analysis_and_returns_503_when_saturated(
    tmp_settings,
) -> None:
    entered = threading.Event()
    release = threading.Event()
    cfg = tmp_settings.model_copy(
        update={
            "max_concurrent_analyses": 1,
            "admission_timeout_seconds": 0.15,
        }
    )
    app = create_app(settings=cfg, backend=_BlockingBackend(entered=entered, release=release))
    png = make_png_bytes(32, 32)

    async def _run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            first_task = asyncio.create_task(
                client.post(
                    "/api/v1/analyses",
                    files={"image": ("one.png", png, "image/png")},
                    data={"analysis_type": "general", "query": "first"},
                )
            )
            assert await asyncio.to_thread(entered.wait, 2.0)

            start = time.monotonic()
            health = await client.get("/api/v1/health")
            elapsed = time.monotonic() - start
            assert health.status_code == 200
            assert elapsed < 1.0, f"/health blocked for {elapsed:.2f}s"

            second = await client.post(
                "/api/v1/analyses",
                files={"image": ("two.png", png, "image/png")},
                data={"analysis_type": "general", "query": "second"},
            )
            assert second.status_code == 503
            assert second.json()["error"]["code"] == "backend_unavailable"

            release.set()
            first = await first_task
            assert first.status_code == 200

    asyncio.run(_run())


def test_cancelled_request_retains_admission_until_worker_finishes(tmp_settings) -> None:
    entered = threading.Event()
    release = threading.Event()
    cfg = tmp_settings.model_copy(update={"max_concurrent_analyses": 1, "admission_timeout_seconds": 0.1})
    app = create_app(settings=cfg, backend=_BlockingBackend(entered=entered, release=release))
    png = make_png_bytes(32, 32)

    async def _run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            first = asyncio.create_task(
                client.post(
                    "/api/v1/analyses",
                    files={"image": ("one.png", png, "image/png")},
                    data={"analysis_type": "general", "query": "first"},
                )
            )
            assert await asyncio.to_thread(entered.wait, 2.0)
            first.cancel()
            with pytest.raises(asyncio.CancelledError):
                await first

            second = await client.post(
                "/api/v1/analyses",
                files={"image": ("two.png", png, "image/png")},
                data={"analysis_type": "general", "query": "second"},
            )
            assert second.status_code == 503
            release.set()

    try:
        asyncio.run(_run())
    finally:
        release.set()


def test_request_content_length_and_comparison_total_byte_bounds(tmp_settings) -> None:
    cfg = tmp_settings.model_copy(
        update={
            "max_image_size_mb": 1.0,
            "max_single_request_bytes": 100_000,
            "max_comparison_request_bytes": 150_000,
        }
    )
    app = create_app(settings=cfg)
    client = TestClient(app)

    big_single = make_png_bytes(32, 32)
    res_single = client.post(
        "/api/v1/analyses",
        files={"image": ("single.png", big_single, "image/png")},
        data={"analysis_type": "general", "query": "check"},
        headers={"Content-Length": "200000"},
    )
    assert res_single.status_code == 413
    assert res_single.json()["error"]["code"] == "payload_too_large"

    res_comp = client.post(
        "/api/v1/comparisons",
        files=[
            ("current_image", ("cur.png", b"a" * 90_000, "image/png")),
            ("prior_image", ("pri.png", b"b" * 90_000, "image/png")),
        ],
        data={"query": "compare"},
    )
    assert res_comp.status_code == 413
    assert res_comp.json()["error"]["code"] == "payload_too_large"


def test_body_limit_middleware_rejects_chunked_oversize_before_multipart_parse(tmp_settings) -> None:
    cfg = tmp_settings.model_copy(update={"max_single_request_bytes": 100})
    app = create_app(settings=cfg)
    client = TestClient(app)
    response = client.post(
        "/api/v1/analyses",
        content=b"x" * 101,
        headers={"Content-Type": "multipart/form-data; boundary=not-parsed"},
    )
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "payload_too_large"


def test_image_and_dicom_predecode_pixel_and_byte_budgets(tmp_settings) -> None:
    cfg = tmp_settings.model_copy(
        update={
            "max_image_pixels": 500,
            "max_decoded_image_bytes": 2_000,
        }
    )
    svc = ImageService(cfg)

    # 30x30 = 900 pixels > 500 budget (compressed PNG is tiny).
    png = make_png_bytes(30, 30, mode="RGB")
    with patch.object(Image.Image, "load", side_effect=AssertionError("must not decode")) as spy:
        with pytest.raises(PayloadTooLargeError):
            svc.process_bytes(png, "bomb.png")
        spy.assert_not_called()

    # A 32x32 uint16 grayscale PNG exceeds a 1-byte-per-pixel budget before load().
    uint16_cfg = tmp_settings.model_copy(update={"max_decoded_image_bytes": 1_024})
    uint16_png = BytesIO()
    Image.new("I;16", (32, 32)).save(uint16_png, format="PNG")
    with patch.object(Image.Image, "load", side_effect=AssertionError("must not decode")) as spy:
        with pytest.raises(PayloadTooLargeError):
            ImageService(uint16_cfg).process_bytes(uint16_png.getvalue(), "wide.png")
        spy.assert_not_called()

    # Header declares 40x40x1 uint16 = 1600 pixels > 500 budget; pixel_array must never run.
    dcm_bomb = _make_dicom_header_only_bomb(rows=40, cols=40)
    with patch.object(
        dicom_decoder,
        "pydicom_pixel_array",
        side_effect=AssertionError("must not decode DICOM pixels"),
    ) as dcm_spy:
        with pytest.raises(PayloadTooLargeError):
            svc.process_bytes(dcm_bomb, "bomb.dcm")
        dcm_spy.assert_not_called()


def test_chat_never_resurrects_deleted_report_and_handles_concurrent_turns_and_corrupt_json(
    tmp_settings,
) -> None:
    entered = threading.Event()
    release = threading.Event()
    report_service = ReportService(tmp_settings)
    stored = report_service.create_and_save(
        analysis_id="a-race",
        raw_text="FINDINGS:\nSynthetic observation.",
        query="Initial query",
        analysis_type=AnalysisType.GENERAL,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_sample_meta(),
    )

    chat_service = ChatService(
        settings=tmp_settings,
        report_service=report_service,
        prompt_service=PromptService(),
        backend=_BlockingBackend(entered=entered, release=release),
    )

    with ThreadPoolExecutor(max_workers=2) as pool:
        future = pool.submit(chat_service.send_message, report_id=stored.report_id, message="hello")
        assert entered.wait(timeout=2.0)
        report_service.delete_report(stored.report_id)
        release.set()
        with pytest.raises(ReportNotFoundError):
            future.result(timeout=3.0)

    assert not (tmp_settings.report_dir / stored.report_id).exists()

    # Concurrent turns against a live report must both persist without losing either turn.
    stored2 = report_service.create_and_save(
        analysis_id="a-conc",
        raw_text="FINDINGS:\nConcurrent chat check.",
        query="Initial query",
        analysis_type=AnalysisType.GENERAL,
        backend_used=BackendType.MOCK,
        model_id="mock-model",
        image_metadata=_sample_meta(),
    )
    fast_chat = ChatService(
        settings=tmp_settings,
        report_service=report_service,
        prompt_service=PromptService(),
        backend=MockBackend(),
    )
    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(fast_chat.send_message, report_id=stored2.report_id, message="Question 1")
        f2 = pool.submit(fast_chat.send_message, report_id=stored2.report_id, message="Question 2")
        f1.result(timeout=3.0)
        f2.result(timeout=3.0)

    history = fast_chat.get_history(stored2.report_id)
    user_msgs = {m.content for m in history.messages if m.role == "user"}
    assert user_msgs == {"Question 1", "Question 2"}

    # No leftover temp files in bundle directory.
    bundle_files = [p.name for p in (tmp_settings.report_dir / stored2.report_id).iterdir()]
    assert not any(name.endswith(".tmp") for name in bundle_files)

    # Corrupt report.json returns a clean domain error without exposing raw file contents.
    corrupt_path = tmp_settings.report_dir / stored2.report_id / "report.json"
    corrupt_path.write_text("{CORRUPT_SENTINEL_CONTENT", encoding="utf-8")
    with pytest.raises(MedVisionError) as exc_info:
        report_service.get_report(stored2.report_id)
    assert "CORRUPT_SENTINEL_CONTENT" not in exc_info.value.message


def test_opt_in_retention_policy_and_max_cap_enforcement(tmp_settings) -> None:
    # Default must be opt-in False: never auto-delete expired or excess reports.
    assert tmp_settings.auto_cleanup_reports is False
    cap_off_cfg = tmp_settings.model_copy(
        update={
            "max_stored_reports": 2,
            "report_retention_days": 30,
            "auto_cleanup_reports": False,
        }
    )
    svc_off = ReportService(cap_off_cfg)
    for i in range(4):
        svc_off.create_and_save(
            analysis_id=f"off-{i}",
            raw_text="FINDINGS:\nKeep all.",
            query="q",
            analysis_type=AnalysisType.GENERAL,
            backend_used=BackendType.MOCK,
            model_id="mock-model",
            image_metadata=_sample_meta(),
        )
    all_dirs = [p for p in cap_off_cfg.report_dir.iterdir() if p.is_dir()]
    assert len(all_dirs) == 4

    # When auto_cleanup_reports=True, post-save and startup enforce both age and max cap.
    cap_on_cfg = tmp_settings.model_copy(
        update={
            "report_dir": tmp_settings.report_dir / "opt_in",
            "max_stored_reports": 2,
            "report_retention_days": 30,
            "auto_cleanup_reports": True,
        }
    )
    svc_on = ReportService(cap_on_cfg)
    created = [
        svc_on.create_and_save(
            analysis_id=f"on-{i}",
            raw_text="FINDINGS:\nBounded.",
            query="q",
            analysis_type=AnalysisType.GENERAL,
            backend_used=BackendType.MOCK,
            model_id="mock-model",
            image_metadata=_sample_meta(),
        )
        for i in range(4)
    ]
    remaining_ids = {item.report_id for item in svc_on.list_reports(limit=10)}
    assert remaining_ids == {created[2].report_id, created[3].report_id}

    # Backdate one report past retention_days and verify startup enforcement cleans it.
    old_report = created[2]
    old_json_path = cap_on_cfg.report_dir / old_report.report_id / "report.json"
    aged = old_report.model_copy(update={"created_at": datetime.now(UTC) - timedelta(days=45)})
    old_json_path.write_text(aged.model_dump_json(indent=2), encoding="utf-8")

    with TestClient(create_app(settings=cap_on_cfg)):
        pass
    assert not old_json_path.exists()
    assert (cap_on_cfg.report_dir / created[3].report_id / "report.json").exists()


def test_report_list_retention_notice_matches_opt_in_policy(tmp_settings) -> None:
    from medvision.api.routes.reports import list_reports

    disabled = tmp_settings.model_copy(update={"auto_cleanup_reports": False})
    disabled_response = list_reports(disabled, ReportService(disabled), 10)
    assert "disabled" in disabled_response.retention_notice.lower()
    assert "remain until manually deleted" in disabled_response.retention_notice

    enabled = tmp_settings.model_copy(update={"auto_cleanup_reports": True})
    enabled_response = list_reports(enabled, ReportService(enabled), 10)
    assert "startup" in enabled_response.retention_notice
    assert "after saving" in enabled_response.retention_notice


def test_health_reports_automatic_cleanup_setting(tmp_settings) -> None:
    from medvision.api.routes.health import health_check
    from medvision.backends.mock import MockBackend

    disabled = tmp_settings.model_copy(update={"auto_cleanup_reports": False})
    response = health_check(disabled, MockBackend())
    assert response.auto_cleanup_reports is False
    assert response.report_retention_days == disabled.report_retention_days


def test_error_and_log_redaction_strips_sentinels(tmp_settings, caplog) -> None:
    sentinel_filename = "PATIENT_SENTINEL_12345.png"
    sentinel_upstream = "UPSTREAM_SECRET_TOKEN_999"
    sentinel_exc = "INTERNAL_DB_PATH_SECRET_777"

    with caplog.at_level(logging.INFO):
        ImageService(tmp_settings).process_bytes(make_png_bytes(32, 32), sentinel_filename)
    assert sentinel_filename not in caplog.text

    def err_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, json={"error": {"message": sentinel_upstream}})

    backend = LlamaCppBackend(
        model_id="google/medgemma-4b-it",
        server_url="http://127.0.0.1:8081",
        http_client=httpx.Client(transport=httpx.MockTransport(err_handler)),
    )
    req = InferenceRequest(
        image=Image.new("RGB", (32, 32), color=(100, 100, 100)),
        system_prompt="sys",
        user_query="q",
        analysis_type=AnalysisType.GENERAL,
        max_new_tokens=64,
        temperature=0.2,
        top_p=0.9,
        do_sample=False,
    )
    with pytest.raises(InferenceExecutionError) as llama_exc:
        backend.generate(req)
    assert sentinel_upstream not in llama_exc.value.message

    class _ExplodingBackend(MockBackend):
        def generate(self, request: InferenceRequest) -> InferenceResult:
            raise RuntimeError(sentinel_exc)

    pipeline = AnalysisPipeline(
        settings=tmp_settings,
        image_service=ImageService(tmp_settings),
        prompt_service=PromptService(),
        backend=_ExplodingBackend(),
        report_service=ReportService(tmp_settings),
    )
    caplog.clear()
    with caplog.at_level(logging.ERROR):
        with pytest.raises(InferenceExecutionError) as pipe_exc:
            pipeline.run(
                image_bytes=make_png_bytes(32, 32),
                filename=sentinel_filename,
                query="check",
            )
    assert sentinel_exc not in pipe_exc.value.message
    assert sentinel_exc not in caplog.text
