"""Integration tests for FastAPI v1 endpoints using synthetic fixtures."""

from __future__ import annotations

import importlib.util

import numpy as np
import pytest
from fastapi.testclient import TestClient

from medvision.api.app import create_app
from medvision.backends.mock import MockBackend
from tests.conftest import make_jpeg_bytes, make_png_bytes, make_synthetic_dicom_bytes


def test_health_and_openapi_docs(tmp_settings) -> None:
    app = create_app(settings=tmp_settings)
    client = TestClient(app)

    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["service"] == "MedVision API"
    assert body["backend"]["type"] == "mock"
    assert body["backend"]["ready"] is True
    assert "Educational and research use only" in body["medical_disclaimer"]

    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    assert "/api/v1/health" in paths
    assert "/api/v1/analyses" in paths
    assert "/api/v1/reports/{report_id}" in paths
    assert "/api/v1/reports/{report_id}/export" in paths


def test_create_analysis_and_export_md_and_arabic_pdf(tmp_settings) -> None:
    if importlib.util.find_spec("uharfbuzz") is None:
        pytest.skip("Unicode PDF shaping requires the uharfbuzz optional dependency.")
    app = create_app(settings=tmp_settings)
    client = TestClient(app)

    arabic_query = "صف الملاحظات في هذه الصورة الطبية"
    resp = client.post(
        "/api/v1/analyses",
        files={"image": ("sample.png", make_png_bytes(48, 36), "image/png")},
        data={"analysis_type": "report", "query": arabic_query},
    )
    assert resp.status_code == 200
    data = resp.json()
    report_id = data["report_id"]
    assert data["analysis_type"] == "report"
    assert data["image_metadata"]["width"] == 48
    assert data["image_metadata"]["height"] == 36
    assert "Findings" in data["sections"]

    # Retrieve stored report JSON
    get_resp = client.get(f"/api/v1/reports/{report_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["report"]["report_id"] == report_id

    # Export Markdown twice -> should remain idempotent
    md_resp = client.get(f"/api/v1/reports/{report_id}/export", params={"format": "md"})
    assert md_resp.status_code == 200
    assert "text/markdown" in md_resp.headers["content-type"]
    assert arabic_query in md_resp.text

    # Export PDF twice -> valid %PDF- without duplicate files
    pdf_resp1 = client.get(f"/api/v1/reports/{report_id}/export", params={"format": "pdf"})
    pdf_resp2 = client.get(f"/api/v1/reports/{report_id}/export", params={"format": "pdf"})
    assert pdf_resp1.status_code == 200
    assert pdf_resp2.status_code == 200
    assert pdf_resp1.headers["content-type"] == "application/pdf"
    assert pdf_resp1.content.startswith(b"%PDF-")


def test_create_analysis_with_synthetic_jpeg_and_dicom(tmp_settings) -> None:
    app = create_app(settings=tmp_settings)
    client = TestClient(app)

    jpeg_resp = client.post(
        "/api/v1/analyses",
        files={"image": ("xray.jpg", make_jpeg_bytes(64, 48), "image/jpeg")},
        data={"analysis_type": "general", "query": "Check synthetic JPEG"},
    )
    assert jpeg_resp.status_code == 200
    assert jpeg_resp.json()["image_metadata"]["format"] == "JPEG"

    rgb_arr = np.full((20, 30, 3), 120, dtype=np.uint8)
    dcm_bytes = make_synthetic_dicom_bytes(rgb_arr, photometric="RGB", samples_per_pixel=3)
    dcm_resp = client.post(
        "/api/v1/analyses",
        files={"image": ("color.dcm", dcm_bytes, "application/dicom")},
        data={"analysis_type": "findings", "query": "Check RGB DICOM"},
    )
    assert dcm_resp.status_code == 200
    meta = dcm_resp.json()["image_metadata"]
    assert meta["format"] == "DICOM"
    assert meta["width"] == 30
    assert meta["height"] == 20
    assert meta["samples_per_pixel"] == 3


def test_api_error_handling_and_cors(tmp_settings) -> None:
    app = create_app(settings=tmp_settings)
    client = TestClient(app)

    # Unsupported extension -> 415
    bad_ext = client.post(
        "/api/v1/analyses",
        files={"image": ("bad.txt", b"hello", "text/plain")},
        data={"analysis_type": "general", "query": "test"},
    )
    assert bad_ext.status_code == 415
    assert bad_ext.json()["error"]["code"] == "unsupported_media_type"

    # Corrupt image -> 400
    corrupt = client.post(
        "/api/v1/analyses",
        files={"image": ("corrupt.png", b"bad-bytes", "image/png")},
        data={"analysis_type": "general", "query": "test"},
    )
    assert corrupt.status_code == 400
    assert corrupt.json()["error"]["code"] == "image_processing_error"

    # Oversized upload -> 413
    too_big = client.post(
        "/api/v1/analyses",
        files={"image": ("big.png", b"0" * (tmp_settings.max_image_size_bytes + 10), "image/png")},
        data={"analysis_type": "general", "query": "test"},
    )
    assert too_big.status_code == 413
    assert too_big.json()["error"]["code"] == "payload_too_large"

    # Unknown report -> 404, invalid ID -> 400
    assert client.get("/api/v1/reports/12345678-1234-1234-1234-1234567890ab").status_code == 404
    assert client.get("/api/v1/reports/bad!id").status_code == 400

    # CORS check: allowed origin vs disallowed origin
    ok_cors = client.options(
        "/api/v1/health",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert ok_cors.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked_cors = client.options(
        "/api/v1/health",
        headers={"Origin": "https://evil.example.com", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in blocked_cors.headers


def test_api_maps_backend_failure_and_unavailability(tmp_settings) -> None:
    app_fail = create_app(settings=tmp_settings, backend=MockBackend(simulate_failure=True))
    res_fail = TestClient(app_fail).post(
        "/api/v1/analyses",
        files={"image": ("ok.png", make_png_bytes(), "image/png")},
        data={"analysis_type": "general", "query": "test"},
    )
    assert res_fail.status_code == 502
    assert res_fail.json()["error"]["code"] == "inference_error"

    app_down = create_app(settings=tmp_settings, backend=MockBackend(ready=False))
    res_down = TestClient(app_down).post(
        "/api/v1/analyses",
        files={"image": ("ok.png", make_png_bytes(), "image/png")},
        data={"analysis_type": "general", "query": "test"},
    )
    assert res_down.status_code == 503
    assert res_down.json()["error"]["code"] == "backend_unavailable"


def test_phase5_clinical_context_comparison_history_delete_and_chat_endpoints(tmp_settings) -> None:
    app = create_app(settings=tmp_settings)
    client = TestClient(app)

    # Health & OpenAPI paths include Phase 5 routes & retention metadata
    health = client.get("/api/v1/health").json()
    assert health["local_storage_only"] is True
    assert health["report_retention_days"] == tmp_settings.report_retention_days

    openapi_paths = client.get("/openapi.json").json()["paths"]
    assert "/api/v1/comparisons" in openapi_paths
    assert "/api/v1/reports" in openapi_paths
    assert "/api/v1/reports/{report_id}/chat" in openapi_paths

    # Analysis with optional ClinicalContext (valid JSON)
    ctx_payload = '{"age": 54, "sex": "male", "symptoms": "Synthetic chest screen", "examination_notes": "PA"}'
    r1 = client.post(
        "/api/v1/analyses",
        files={"image": ("study_a.png", make_png_bytes(44, 32), "image/png")},
        data={
            "analysis_type": "general",
            "query": "Analyze with context",
            "clinical_context": ctx_payload,
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    report_1 = d1["report_id"]
    assert d1["clinical_context"]["age"] == 54
    assert d1["clinical_context"]["sex"] == "male"
    assert d1["structured_sections"]["limitations"] is not None

    # Invalid clinical_context (negative age or malformed JSON) -> 400 validation_error
    bad_ctx = client.post(
        "/api/v1/analyses",
        files={"image": ("study_bad.png", make_png_bytes(), "image/png")},
        data={"analysis_type": "general", "query": "Bad context", "clinical_context": '{"age": -5}'},
    )
    assert bad_ctx.status_code == 400
    assert bad_ctx.json()["error"]["code"] == "validation_error"

    # Two-image Comparison endpoint (PNG + DICOM)
    prior_dcm = make_synthetic_dicom_bytes(
        np.full((24, 28), 110, dtype=np.uint16),
        photometric="MONOCHROME2",
    )
    comp = client.post(
        "/api/v1/comparisons",
        files=[
            ("current_image", ("current.png", make_png_bytes(60, 40), "image/png")),
            ("prior_image", ("prior.dcm", prior_dcm, "application/dicom")),
        ],
        data={"query": "Compare current PNG vs prior DICOM"},
    )
    assert comp.status_code == 200
    comp_data = comp.json()
    report_2 = comp_data["report_id"]
    assert comp_data["analysis_type"] == "comparison"
    assert comp_data["comparison_metadata"]["current_image"]["filename"] == "current.png"
    assert comp_data["comparison_metadata"]["prior_image"]["filename"] == "prior.dcm"
    assert len(comp_data["comparison_metadata"]["technical_differences"]) >= 1

    # Invalid second image in comparison -> 415
    bad_comp = client.post(
        "/api/v1/comparisons",
        files=[
            ("current_image", ("current.png", make_png_bytes(), "image/png")),
            ("prior_image", ("prior.txt", b"not-image", "text/plain")),
        ],
        data={"query": "Should fail"},
    )
    assert bad_comp.status_code == 415

    # Follow-up Chat strictly isolated between report_1 and report_2
    chat_post = client.post(
        f"/api/v1/reports/{report_1}/chat",
        json={"message": "What are the limitations of study_a?"},
    )
    assert chat_post.status_code == 200
    assert chat_post.json()["report_id"] == report_1
    assert "mock" in chat_post.json()["assistant_message"]["content"].lower()

    chat_r1 = client.get(f"/api/v1/reports/{report_1}/chat")
    chat_r2 = client.get(f"/api/v1/reports/{report_2}/chat")
    assert chat_r1.status_code == 200 and len(chat_r1.json()["messages"]) == 2
    assert chat_r2.status_code == 200 and chat_r2.json()["messages"] == []

    # List persisted reports (newest-first)
    listing = client.get("/api/v1/reports")
    assert listing.status_code == 200
    list_body = listing.json()
    assert list_body["total"] == 2
    assert [item["report_id"] for item in list_body["items"]] == [report_2, report_1]
    assert list_body["items"][0]["is_comparison"] is True

    # Delete report_1 -> subsequent GET report and GET chat return 404
    deleted = client.delete(f"/api/v1/reports/{report_1}")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True

    assert client.get(f"/api/v1/reports/{report_1}").status_code == 404
    assert client.get(f"/api/v1/reports/{report_1}/chat").status_code == 404
    assert client.delete(f"/api/v1/reports/{report_1}").status_code == 404
