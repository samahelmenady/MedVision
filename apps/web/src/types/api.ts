export type AnalysisType =
  | "general"
  | "findings"
  | "differential"
  | "report"
  | "comparison"
  | "patient_friendly";

export type BackendType = "mock" | "transformers" | "llamacpp_server";

export type ExportFormat = "md" | "pdf";

export type WorkspaceStatus = "idle" | "running" | "done" | "error";

export type ClinicalSex = "female" | "male" | "other" | "unspecified";

export interface ErrorDetail {
  code: string;
  message: string;
  details: Record<string, unknown>;
}

export interface ErrorResponse {
  error: ErrorDetail;
}

export interface BackendHealth {
  type: BackendType;
  ready: boolean;
  model_id: string;
  detail: string | null;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  backend: BackendHealth;
  local_storage_only: boolean;
  report_retention_days?: number;
  auto_cleanup_reports?: boolean;
  max_stored_reports?: number;
  medical_disclaimer: string;
}

export interface ClinicalContext {
  age?: number | null;
  sex?: ClinicalSex | null;
  symptoms?: string | null;
  clinical_history?: string | null;
  examination_notes?: string | null;
}

export interface ImageMetadata {
  filename: string;
  format: string;
  width: number;
  height: number;
  original_width: number;
  original_height: number;
  mode: string;
  modality: string | null;
  photometric_interpretation: string | null;
  samples_per_pixel: number;
  num_frames: number;
  window_center: number | null;
  window_width: number | null;
  rescale_applied: boolean;
  monochrome1_inverted: boolean;
}

export interface ComparisonMetadata {
  current_image: ImageMetadata;
  prior_image: ImageMetadata;
  technical_differences: Record<string, string>;
}

export interface StructuredSections {
  findings: string | null;
  impression: string | null;
  differential_diagnosis: string | null;
  limitations: string | null;
  recommendations: string | null;
}

export interface AnalysisResult {
  analysis_id: string;
  report_id: string;
  created_at: string;
  status: string;
  backend_used: BackendType;
  model_id: string;
  analysis_type: AnalysisType;
  query: string;
  clinical_context: ClinicalContext | null;
  image_metadata: ImageMetadata;
  comparison_metadata: ComparisonMetadata | null;
  sections: Record<string, string>;
  structured_sections: StructuredSections;
  raw_text: string;
  markdown: string;
  truncated: boolean;
  warnings: string[];
  disclaimer: string;
}

export interface StoredReport {
  report_id: string;
  analysis_id: string;
  created_at: string;
  model_id: string;
  backend_used: BackendType;
  analysis_type: AnalysisType;
  query: string;
  clinical_context: ClinicalContext | null;
  image_metadata: ImageMetadata;
  comparison_metadata: ComparisonMetadata | null;
  sections: Record<string, string>;
  structured_sections: StructuredSections;
  raw_text: string;
  markdown: string;
  truncated: boolean;
  warnings: string[];
  disclaimer: string;
}

export interface ReportDetailResponse {
  report: StoredReport;
  available_exports: ExportFormat[];
}

export interface ReportSummary {
  report_id: string;
  created_at: string;
  analysis_type: AnalysisType;
  backend_used: BackendType;
  model_id: string;
  filename: string;
  image_format: string;
  modality: string | null;
  is_comparison: boolean;
  truncated: boolean;
  summary: string;
}

export interface ReportListResponse {
  items: ReportSummary[];
  total: number;
  local_storage_only: boolean;
  retention_notice: string;
}

export interface DeleteReportResponse {
  deleted: boolean;
  report_id: string;
}

export interface ChatTurn {
  turn_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  backend_used: BackendType | null;
}

export interface ChatHistoryResponse {
  report_id: string;
  backend_used: BackendType;
  messages: ChatTurn[];
  disclaimer: string;
}

export interface ChatMessageResponse {
  report_id: string;
  user_message: ChatTurn;
  assistant_message: ChatTurn;
  messages: ChatTurn[];
  backend_used: BackendType;
  truncated: boolean;
  warnings: string[];
  disclaimer: string;
}

export interface LoadedImageFile {
  file: File;
  name: string;
  sizeBytes: number;
  extension: string;
  isDicom: boolean;
  previewUrl: string | null;
  naturalWidth: number | null;
  naturalHeight: number | null;
  isSyntheticSample?: boolean;
}
