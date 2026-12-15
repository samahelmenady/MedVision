"""HTTP client backend integrating llama-server (GGUF + mmproj multimodal vision)."""

from __future__ import annotations

import base64
import io
from typing import Any

import httpx
from PIL import Image

from medvision.backends.base import (
    ChatInferenceRequest,
    ComparisonInferenceRequest,
    InferenceBackend,
    InferenceRequest,
    InferenceResult,
)
from medvision.core.exceptions import BackendUnavailableError, InferenceExecutionError
from medvision.core.logging import get_logger
from medvision.schemas.analysis import BackendHealth, ImageMetadata
from medvision.schemas.common import BackendType

logger = get_logger(__name__)

_DEFAULT_STOP_SEQUENCES = ["<end_of_turn>", "<eos>"]


class LlamaCppBackend(InferenceBackend):
    """Real MedGemma inference backend over llama.cpp's OpenAI-compatible HTTP server."""

    def __init__(
        self,
        model_id: str,
        server_url: str,
        *,
        timeout_seconds: float = 180.0,
        health_timeout_seconds: float = 3.0,
        api_key: str | None = None,
        http_client: httpx.Client | None = None,
    ) -> None:
        self._model_id = model_id
        self._server_url = server_url.rstrip("/")
        self._timeout_seconds = timeout_seconds
        self._health_timeout_seconds = health_timeout_seconds
        self._api_key = api_key
        self._injected_client = http_client

    @property
    def backend_type(self) -> BackendType:
        return BackendType.LLAMACPP_SERVER

    @property
    def model_id(self) -> str:
        return self._model_id

    def is_ready(self) -> bool:
        """Query llama-server /health without throwing; return True only when loaded."""
        return self._probe_health()[0]

    def health(self) -> BackendHealth:
        """Return structured readiness details for llama-server (never falls back to mock)."""
        ready, detail = self._probe_health()
        return BackendHealth(
            type=BackendType.LLAMACPP_SERVER,
            ready=ready,
            model_id=self._model_id,
            detail=detail,
        )

    def generate(self, request: InferenceRequest) -> InferenceResult:
        """Run single-image multimodal inference via llama-server /v1/chat/completions."""
        if request is None:
            ready, detail = self._probe_health()
            raise BackendUnavailableError(
                detail or "llama-server inference request missing or server unavailable.",
                details={"backend": self.backend_type.value, "server_url": self._server_url},
            )

        data_uri = self._image_to_data_uri(request.image)
        messages: list[dict[str, Any]] = [
            {"role": "system", "content": request.system_prompt},
            {
                "role": "user",
                "content": [
                    {"type": "image_url", "image_url": {"url": data_uri}},
                    {"type": "text", "text": request.user_query},
                ],
            },
        ]
        return self._post_chat_completion(
            messages=messages,
            max_tokens=request.max_new_tokens,
            temperature=request.temperature if request.do_sample else 0.0,
            top_p=request.top_p,
            do_sample=request.do_sample,
        )

    def generate_comparison(self, request: ComparisonInferenceRequest) -> InferenceResult:
        """Run two-image comparative multimodal inference via llama-server."""
        cur_uri = self._image_to_data_uri(request.current_image)
        pri_uri = self._image_to_data_uri(request.prior_image)

        meta_summary = (
            f"Current study: {request.current_metadata.filename} "
            f"({request.current_metadata.width}x{request.current_metadata.height}, "
            f"{request.current_metadata.format}). "
            f"Prior study: {request.prior_metadata.filename} "
            f"({request.prior_metadata.width}x{request.prior_metadata.height}, "
            f"{request.prior_metadata.format})."
        )
        messages: list[dict[str, Any]] = [
            {"role": "system", "content": request.system_prompt},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": f"{meta_summary}\n\nImage 1 (CURRENT study):"},
                    {"type": "image_url", "image_url": {"url": cur_uri}},
                    {"type": "text", "text": "Image 2 (PRIOR study):"},
                    {"type": "image_url", "image_url": {"url": pri_uri}},
                    {"type": "text", "text": request.user_query},
                ],
            },
        ]
        return self._post_chat_completion(
            messages=messages,
            max_tokens=request.max_new_tokens,
            temperature=request.temperature if request.do_sample else 0.0,
            top_p=request.top_p,
            do_sample=request.do_sample,
        )

    def generate_chat(self, request: ChatInferenceRequest) -> InferenceResult:
        """Run follow-up text generation scoped strictly to one stored report."""
        image_note = self._format_image_summary(request.image_metadata)
        system_content = (
            f"{request.system_prompt}\n\n"
            f"Report ID: {request.report_id}\n"
            f"Analysis Mode: {request.analysis_type.value}\n"
            f"Image Metadata: {image_note}\n\n"
            f"Stored Report Context:\n{request.report_summary_context}"
        )

        messages: list[dict[str, Any]] = [{"role": "system", "content": system_content}]
        # Gemma 3 chat template enforces alternating user / assistant roles after system.
        last_role = "system"
        for turn in request.history:
            role = "assistant" if turn.role == "assistant" else "user"
            content = turn.content.strip()
            if not content:
                continue
            if role == last_role:
                messages[-1]["content"] = f"{messages[-1]['content']}\n\n{content}"
            else:
                if last_role == "system" and role == "assistant":
                    messages.append({"role": "user", "content": "Review the report context."})
                messages.append({"role": role, "content": content})
                last_role = role

        if last_role == "user":
            messages.append({"role": "assistant", "content": "Understood. Please continue."})

        messages.append({"role": "user", "content": request.user_message})

        return self._post_chat_completion(
            messages=messages,
            max_tokens=request.max_new_tokens,
            temperature=request.temperature,
            top_p=request.top_p,
            do_sample=request.temperature > 0.0,
        )

    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self._api_key:
            headers["Authorization"] = f"Bearer {self._api_key}"
        return headers

    def _build_client(self, timeout_seconds: float) -> tuple[httpx.Client, bool]:
        if self._injected_client is not None:
            return self._injected_client, False
        return httpx.Client(timeout=timeout_seconds), True

    def _probe_health(self) -> tuple[bool, str]:
        client, owns_client = self._build_client(self._health_timeout_seconds)
        try:
            response = client.get(f"{self._server_url}/health", headers=self._headers())
        except httpx.RequestError as exc:
            return (
                False,
                f"llama-server unreachable at {self._server_url}: {type(exc).__name__}.",
            )
        finally:
            if owns_client:
                client.close()

        if response.status_code == 200:
            try:
                body = response.json()
            except ValueError:
                body = {}
            status = str(body.get("status", "ok")).lower()
            if status in {"ok", "ready", ""}:
                return True, f"Connected to llama-server at {self._server_url}."
            if status in {"loading model", "loading"}:
                return False, f"llama-server at {self._server_url} is still loading model."
            return False, f"llama-server health status '{status}' at {self._server_url}."

        if response.status_code == 503:
            return False, f"llama-server at {self._server_url} is loading model (HTTP 503)."
        return (
            False,
            f"llama-server at {self._server_url} returned HTTP {response.status_code}.",
        )

    def _post_chat_completion(
        self,
        *,
        messages: list[dict[str, Any]],
        max_tokens: int,
        temperature: float,
        top_p: float,
        do_sample: bool,
    ) -> InferenceResult:
        payload: dict[str, Any] = {
            "model": self._model_id,
            "messages": messages,
            "max_tokens": max_tokens,
            "temperature": temperature if do_sample else 0.0,
            "stop": _DEFAULT_STOP_SEQUENCES,
            "stream": False,
        }
        if do_sample:
            payload["top_p"] = top_p

        client, owns_client = self._build_client(self._timeout_seconds)
        try:
            response = client.post(
                f"{self._server_url}/v1/chat/completions",
                json=payload,
                headers=self._headers(),
                timeout=self._timeout_seconds,
            )
        except httpx.TimeoutException as exc:
            raise InferenceExecutionError(
                f"llama-server timed out after {self._timeout_seconds:.0f}s during inference.",
                details={"backend": self.backend_type.value, "server_url": self._server_url},
            ) from exc
        except httpx.RequestError as exc:
            logger.warning("llama-server connection failure (type=%s)", type(exc).__name__)
            raise BackendUnavailableError(
                "Could not connect to the configured llama-server.",
                details={"backend": self.backend_type.value},
            ) from exc
        finally:
            if owns_client:
                client.close()

        if response.status_code == 503:
            raise BackendUnavailableError(
                f"llama-server at {self._server_url} is unavailable or loading model (503).",
                details={"backend": self.backend_type.value, "status_code": 503},
            )

        if response.status_code >= 400:
            logger.warning("llama-server returned HTTP %d", response.status_code)
            raise InferenceExecutionError(
                f"llama-server returned HTTP {response.status_code}.",
                details={
                    "backend": self.backend_type.value,
                    "status_code": response.status_code,
                },
            )

        try:
            data = response.json()
            choices = data["choices"]
            first_choice = choices[0]
            text = (first_choice["message"]["content"] or "").strip()
            finish_reason = str(first_choice.get("finish_reason") or "stop")
            usage = data.get("usage") or {}
            tokens_generated = usage.get("completion_tokens")
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            logger.warning("Malformed JSON response from llama-server (type=%s)", type(exc).__name__)
            raise InferenceExecutionError(
                "Malformed JSON response from llama-server.",
                details={"backend": self.backend_type.value},
            ) from exc

        text = self._post_process_output(text)
        if not text:
            raise InferenceExecutionError(
                "llama-server returned an empty response.",
                details={"backend": self.backend_type.value, "finish_reason": finish_reason},
            )

        logger.info(
            "llama-server inference finished (finish_reason=%s, tokens=%s)",
            finish_reason,
            tokens_generated,
        )
        return InferenceResult(
            text=text,
            backend_type=BackendType.LLAMACPP_SERVER,
            model_id=self._model_id,
            finish_reason=finish_reason,
            tokens_generated=int(tokens_generated) if tokens_generated is not None else None,
        )

    @staticmethod
    def _image_to_data_uri(image: Image.Image) -> str:
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
        return f"data:image/png;base64,{encoded}"

    @staticmethod
    def _post_process_output(text: str) -> str:
        cleaned = text.strip()
        for prefix in ("assistant\n", "Assistant:\n", "Response:\n"):
            if cleaned.startswith(prefix):
                cleaned = cleaned[len(prefix) :].strip()
        return cleaned

    @staticmethod
    def _extract_error_message(response: httpx.Response) -> str:
        try:
            body = response.json()
            if isinstance(body, dict):
                err = body.get("error")
                if isinstance(err, dict) and err.get("message"):
                    return str(err["message"])
                if body.get("detail"):
                    return str(body["detail"])
        except ValueError:
            pass
        return response.text[:250] or "Unknown server error"

    @staticmethod
    def _format_image_summary(meta: ImageMetadata) -> str:
        parts = [f"{meta.filename} ({meta.format}, {meta.width}x{meta.height} px)"]
        if meta.modality:
            parts.append(f"modality={meta.modality}")
        if meta.photometric_interpretation:
            parts.append(f"photometric={meta.photometric_interpretation}")
        return ", ".join(parts)
