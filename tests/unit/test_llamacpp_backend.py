"""MockTransport unit and API integration tests for LlamaCppBackend."""

from __future__ import annotations

import json

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from medvision.api.app import create_app
from medvision.backends.base import (
    ChatInferenceRequest,
    ComparisonInferenceRequest,
    InferenceRequest,
)
from medvision.backends.llamacpp import LlamaCppBackend
from medvision.core.exceptions import BackendUnavailableError, InferenceExecutionError
from medvision.schemas.analysis import ImageMetadata
from medvision.schemas.chat import ChatTurn
from medvision.schemas.common import AnalysisType, BackendType
from tests.conftest import make_png_bytes


def _sample_metadata(name: str = "sample.png") -> ImageMetadata:
    return ImageMetadata(
        filename=name,
        format="PNG",
        width=64,
        height=64,
        original_width=64,
        original_height=64,
        mode="RGB",
        samples_per_pixel=3,
        num_frames=1,
    )


def test_llamacpp_health_probes_ok_loading_and_unreachable() -> None:
    def ok_handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/health"
        return httpx.Response(200, json={"status": "ok"})

    client_ok = httpx.Client(transport=httpx.MockTransport(ok_handler))
    backend_ok = LlamaCppBackend(
        model_id="google/medgemma-4b-it",
        server_url="http://127.0.0.1:8081/",
        http_client=client_ok,
    )
    assert backend_ok.is_ready() is True
    assert backend_ok.health().ready is True

    def loading_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, json={"error": {"message": "Loading model"}})

    client_loading = httpx.Client(transport=httpx.MockTransport(loading_handler))
    backend_loading = LlamaCppBackend(
        model_id="google/medgemma-4b-it",
        server_url="http://127.0.0.1:8081",
        http_client=client_loading,
    )
    assert backend_loading.is_ready() is False
    assert "503" in (backend_loading.health().detail or "")

    def offline_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("Connection refused", request=request)

    client_offline = httpx.Client(transport=httpx.MockTransport(offline_handler))
    backend_offline = LlamaCppBackend(
        model_id="google/medgemma-4b-it",
        server_url="http://127.0.0.1:8081",
        http_client=client_offline,
    )
    assert backend_offline.is_ready() is False
    assert "unreachable" in (backend_offline.health().detail or "").lower()


def test_llamacpp_generate_comparison_and_chat_payloads() -> None:
    captured_payloads: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/health":
            return httpx.Response(200, json={"status": "ok"})
        body = json.loads(request.content.decode("utf-8"))
        captured_payloads.append(body)
        if len(captured_payloads) == 1:
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": "FINDINGS:\nClear synthetic field.\nIMPRESSION:\nNormal test pattern."
                            },
                            "finish_reason": "stop",
                        }
                    ],
                    "usage": {"completion_tokens": 18},
                },
            )
        if len(captured_payloads) == 2:
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": "COMPARISON:\nTwo synthetic images evaluated side-by-side."
                            },
                            "finish_reason": "length",
                        }
                    ],
                    "usage": {"completion_tokens": 25},
                },
            )
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {"content": "Follow-up response based on report context."},
                        "finish_reason": "stop",
                    }
                ],
                "usage": {"completion_tokens": 9},
            },
        )

    backend = LlamaCppBackend(
        model_id="google/medgemma-4b-it",
        server_url="http://127.0.0.1:8081",
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )

    img = Image.new("RGB", (64, 64), color=(140, 140, 140))
    single = backend.generate(
        InferenceRequest(
            image=img,
            system_prompt="System instruction.",
            user_query="Describe visible findings.",
            analysis_type=AnalysisType.GENERAL,
            max_new_tokens=256,
            temperature=0.2,
            top_p=0.9,
            do_sample=False,
        )
    )
    assert single.backend_type == BackendType.LLAMACPP_SERVER
    assert single.tokens_generated == 18
    assert single.finish_reason == "stop"
    user_blocks = captured_payloads[0]["messages"][1]["content"]
    assert user_blocks[0]["type"] == "image_url"
    assert user_blocks[0]["image_url"]["url"].startswith("data:image/png;base64,")
    assert captured_payloads[0]["temperature"] == 0.0

    comp = backend.generate_comparison(
        ComparisonInferenceRequest(
            current_image=img,
            prior_image=img,
            current_metadata=_sample_metadata("cur.png"),
            prior_metadata=_sample_metadata("pri.png"),
            system_prompt="Compare prompt.",
            user_query="Compare current vs prior.",
            max_new_tokens=512,
            temperature=0.2,
            top_p=0.9,
            do_sample=True,
        )
    )
    assert comp.finish_reason == "length"
    comp_blocks = captured_payloads[1]["messages"][1]["content"]
    image_blocks = [item for item in comp_blocks if item["type"] == "image_url"]
    assert len(image_blocks) == 2

    chat = backend.generate_chat(
        ChatInferenceRequest(
            report_id="12345678-1234-4123-8123-1234567890ab",
            analysis_type=AnalysisType.GENERAL,
            report_summary_context="FINDINGS: Clear.",
            image_metadata=_sample_metadata(),
            history=(
                ChatTurn(
                    turn_id="1",
                    role="user",
                    content="Any lesion?",
                    created_at="2026-12-11T00:00:00Z",
                ),
            ),
            user_message="Summarize limitations.",
            system_prompt="Chat system.",
        )
    )
    assert "Follow-up response" in chat.text
    chat_roles = [msg["role"] for msg in captured_payloads[2]["messages"]]
    assert chat_roles == ["system", "user", "assistant", "user"]


def test_llamacpp_errors_never_fallback_to_mock(tmp_settings) -> None:
    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("Timed out", request=request)

    backend_timeout = LlamaCppBackend(
        model_id="google/medgemma-4b-it",
        server_url="http://127.0.0.1:8081",
        http_client=httpx.Client(transport=httpx.MockTransport(timeout_handler)),
    )
    img = Image.new("RGB", (32, 32), color=(100, 100, 100))
    req = InferenceRequest(
        image=img,
        system_prompt="sys",
        user_query="q",
        analysis_type=AnalysisType.GENERAL,
        max_new_tokens=64,
        temperature=0.2,
        top_p=0.9,
        do_sample=False,
    )
    with pytest.raises(InferenceExecutionError):
        backend_timeout.generate(req)

    def down_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, json={"error": {"message": "Model loading"}})

    backend_down = LlamaCppBackend(
        model_id="google/medgemma-4b-it",
        server_url="http://127.0.0.1:8081",
        http_client=httpx.Client(transport=httpx.MockTransport(down_handler)),
    )
    with pytest.raises(BackendUnavailableError):
        backend_down.generate(req)

    def ok_app_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/health":
            return httpx.Response(200, json={"status": "ok"})
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {"content": "FINDINGS:\nNormal synthetic radiograph.\nLIMITATIONS:\nResearch only."},
                        "finish_reason": "stop",
                    }
                ]
            },
        )

    backend_live = LlamaCppBackend(
        model_id="google/medgemma-4b-it",
        server_url="http://127.0.0.1:8081",
        http_client=httpx.Client(transport=httpx.MockTransport(ok_app_handler)),
    )
    app = create_app(settings=tmp_settings, backend=backend_live)
    client = TestClient(app)

    res = client.post(
        "/api/v1/analyses",
        files={"image": ("synthetic.png", make_png_bytes(48, 48), "image/png")},
        data={"analysis_type": "findings", "query": "Analyze image"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["backend_used"] == "llamacpp_server"
    assert body["sections"]["Findings"] == "Normal synthetic radiograph."
