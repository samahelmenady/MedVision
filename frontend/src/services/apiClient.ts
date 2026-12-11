import type {
  AnalysisResult,
  AnalysisType,
  ChatHistoryResponse,
  ChatMessageResponse,
  ClinicalContext,
  DeleteReportResponse,
  ErrorResponse,
  ExportFormat,
  HealthResponse,
  ReportDetailResponse,
  ReportListResponse,
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const API_V1 = `${API_BASE}/api/v1`;

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code = "api_error",
    details: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  try {
    const data = (await response.json()) as Partial<ErrorResponse>;
    if (data?.error?.message) {
      return new ApiClientError(
        data.error.message,
        response.status,
        data.error.code ?? "api_error",
        data.error.details ?? {}
      );
    }
  } catch {
    // Non-JSON error body
  }
  return new ApiClientError(
    `Request failed with status ${response.status}`,
    response.status,
    "http_error"
  );
}

function serializeClinicalContext(context?: ClinicalContext | null): string | null {
  if (!context) return null;
  const cleaned: ClinicalContext = {};
  if (context.age !== undefined && context.age !== null) cleaned.age = context.age;
  if (context.sex) cleaned.sex = context.sex;
  if (context.symptoms?.trim()) cleaned.symptoms = context.symptoms.trim();
  if (context.clinical_history?.trim()) cleaned.clinical_history = context.clinical_history.trim();
  if (context.examination_notes?.trim()) cleaned.examination_notes = context.examination_notes.trim();
  return Object.keys(cleaned).length > 0 ? JSON.stringify(cleaned) : null;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_V1}/health`, { signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiClientError(
      "Unable to reach MedVision backend API. Ensure FastAPI is running on port 8000.",
      0,
      "network_error"
    );
  }
  if (!response.ok) throw await parseErrorResponse(response);
  return (await response.json()) as HealthResponse;
}

export async function submitAnalysis(params: {
  file: File;
  analysisType: AnalysisType;
  query: string;
  clinicalContext?: ClinicalContext | null;
  signal?: AbortSignal;
}): Promise<AnalysisResult> {
  const formData = new FormData();
  formData.append("image", params.file);
  formData.append("analysis_type", params.analysisType);
  formData.append("query", params.query);
  const ctxJson = serializeClinicalContext(params.clinicalContext);
  if (ctxJson) formData.append("clinical_context", ctxJson);

  let response: Response;
  try {
    response = await fetch(`${API_V1}/analyses`, {
      method: "POST",
      body: formData,
      signal: params.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiClientError(
      "Network error while uploading image to MedVision API.",
      0,
      "network_error"
    );
  }
  if (!response.ok) throw await parseErrorResponse(response);
  return (await response.json()) as AnalysisResult;
}

export async function submitComparison(params: {
  currentFile: File;
  priorFile: File;
  query: string;
  clinicalContext?: ClinicalContext | null;
  signal?: AbortSignal;
}): Promise<AnalysisResult> {
  const formData = new FormData();
  formData.append("current_image", params.currentFile);
  formData.append("prior_image", params.priorFile);
  formData.append("query", params.query);
  const ctxJson = serializeClinicalContext(params.clinicalContext);
  if (ctxJson) formData.append("clinical_context", ctxJson);

  let response: Response;
  try {
    response = await fetch(`${API_V1}/comparisons`, {
      method: "POST",
      body: formData,
      signal: params.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiClientError(
      "Network error while uploading comparison images to MedVision API.",
      0,
      "network_error"
    );
  }
  if (!response.ok) throw await parseErrorResponse(response);
  return (await response.json()) as AnalysisResult;
}

export async function fetchReports(
  limit = 50,
  signal?: AbortSignal
): Promise<ReportListResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_V1}/reports?limit=${limit}`, { signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiClientError("Network error while loading report history.", 0, "network_error");
  }
  if (!response.ok) throw await parseErrorResponse(response);
  return (await response.json()) as ReportListResponse;
}

export async function fetchReport(
  reportId: string,
  signal?: AbortSignal
): Promise<ReportDetailResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_V1}/reports/${encodeURIComponent(reportId)}`, { signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiClientError("Network error while loading saved report.", 0, "network_error");
  }
  if (!response.ok) throw await parseErrorResponse(response);
  return (await response.json()) as ReportDetailResponse;
}

export async function deleteReport(reportId: string): Promise<DeleteReportResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_V1}/reports/${encodeURIComponent(reportId)}`, {
      method: "DELETE",
    });
  } catch {
    throw new ApiClientError("Network error while deleting report.", 0, "network_error");
  }
  if (!response.ok) throw await parseErrorResponse(response);
  return (await response.json()) as DeleteReportResponse;
}

export async function downloadReportExport(
  reportId: string,
  format: ExportFormat
): Promise<{ blob: Blob; filename: string }> {
  let response: Response;
  try {
    response = await fetch(
      `${API_V1}/reports/${encodeURIComponent(reportId)}/export?format=${format}`
    );
  } catch {
    throw new ApiClientError("Network error while downloading report export.", 0, "network_error");
  }
  if (!response.ok) throw await parseErrorResponse(response);

  const disposition = response.headers.get("content-disposition") ?? "";
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const fallbackName = `medvision_report_${reportId.slice(0, 8)}.${format}`;
  return {
    blob: await response.blob(),
    filename: match?.[1] ?? fallbackName,
  };
}

export async function fetchReportChat(
  reportId: string,
  signal?: AbortSignal
): Promise<ChatHistoryResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_V1}/reports/${encodeURIComponent(reportId)}/chat`, { signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiClientError("Network error while loading follow-up chat.", 0, "network_error");
  }
  if (!response.ok) throw await parseErrorResponse(response);
  return (await response.json()) as ChatHistoryResponse;
}

export async function sendReportChat(
  reportId: string,
  message: string
): Promise<ChatMessageResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_V1}/reports/${encodeURIComponent(reportId)}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });
  } catch {
    throw new ApiClientError("Network error while sending follow-up question.", 0, "network_error");
  }
  if (!response.ok) throw await parseErrorResponse(response);
  return (await response.json()) as ChatMessageResponse;
}
