import { incrementMetric } from "./metrics.js";
import { meterDeepSeekUsage, meterGeminiUsage } from "./aiUsageMeter.js";

const GEMINI_SURFACES = new Set([
  "chat",
  "meal_scan",
  "search_grounding",
  "embedding",
  "kb_suggestion",
]);
const GEMINI_SEARCH_GROUNDING_DISPOSITIONS = new Set([
  "privacy_blocked",
  "not_configured",
  "request_rejected",
  "permission_denied",
  "rate_limited",
  "upstream_error",
  "http_error",
  "invalid_response",
  "network_error",
  "aborted",
  "no_supported_source",
  "grounded",
]);
const positiveInteger = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
};

const DEEPSEEK_SURFACES = new Set(["chat", "kb_selection", "web_grounding", "query_rewrite"]);
const deepseekTokens = (value) =>
  Number.isSafeInteger(value) && value > 0 && value <= 1_000_000 ? value : 0;

export const recordDeepSeekRequest = (surface) => {
  if (!DEEPSEEK_SURFACES.has(surface)) throw new Error("Unknown DeepSeek surface");
  incrementMetric(`provider.deepseek_${surface}_requests`);
};

export const recordDeepSeekResult = (surface, { success, usage = {} } = {}) => {
  if (!DEEPSEEK_SURFACES.has(surface)) throw new Error("Unknown DeepSeek surface");
  incrementMetric(`provider.deepseek_${surface}_${success ? "succeeded" : "failed"}`);
  meterDeepSeekUsage(surface, usage);
  const tokens = {
    prompt_tokens: deepseekTokens(usage?.prompt_tokens),
    output_tokens: deepseekTokens(usage?.completion_tokens),
    total_tokens: deepseekTokens(usage?.total_tokens),
  };
  for (const [unit, amount] of Object.entries(tokens)) {
    if (amount > 0) incrementMetric(`provider.deepseek_${surface}_${unit}`, amount);
  }
};

export const recordGeminiRequest = (surface) => {
  if (!GEMINI_SURFACES.has(surface)) throw new Error("Unknown Gemini surface");
  incrementMetric(`provider.gemini_${surface}_requests`);
};

export const recordGeminiResult = (surface, { success, usage = {} } = {}) => {
  if (!GEMINI_SURFACES.has(surface)) throw new Error("Unknown Gemini surface");
  incrementMetric(
    `provider.gemini_${surface}_${success ? "succeeded" : "failed"}`,
  );
  meterGeminiUsage(surface, usage);
  const values = {
    prompt_tokens: positiveInteger(
      usage.promptTokens ?? usage.promptTokenCount,
    ),
    output_tokens: positiveInteger(
      usage.outputTokens ?? usage.candidatesTokenCount,
    ),
    total_tokens: positiveInteger(usage.totalTokens ?? usage.totalTokenCount),
  };
  for (const [unit, amount] of Object.entries(values)) {
    if (amount > 0) incrementMetric(`provider.gemini_${surface}_${unit}`, amount);
  }
};

export const recordGeminiChatDisposition = (outcome) => {
  if (!new Set(["unavailable", "rate_limited", "not_required"]).has(outcome)) {
    throw new Error("Unknown Gemini chat disposition");
  }
  incrementMetric(`provider.gemini_chat_${outcome}`);
};

export const recordGeminiSearchGroundingDisposition = (outcome) => {
  if (!GEMINI_SEARCH_GROUNDING_DISPOSITIONS.has(outcome)) {
    throw new Error("Unknown Gemini search grounding disposition");
  }
  incrementMetric(`provider.gemini_search_grounding_${outcome}`);
};

export const recordResendUsage = (outcome) => {
  if (!new Set(["attempts", "sent", "failed", "disabled"]).has(outcome)) {
    throw new Error("Unknown Resend usage outcome");
  }
  incrementMetric(`provider.resend_${outcome}`);
};

export const recordCloudinaryUsage = ({ operation, success, bytes = 0 }) => {
  if (!new Set(["upload", "delete"]).has(operation)) {
    throw new Error("Unknown Cloudinary operation");
  }
  if (operation === "upload") {
    incrementMetric(
      success
        ? "provider.cloudinary_uploads"
        : "provider.cloudinary_upload_failures",
    );
    const byteCount = positiveInteger(bytes);
    if (success && byteCount > 0) {
      incrementMetric("provider.cloudinary_upload_bytes", byteCount);
    }
    return;
  }
  incrementMetric(
    success
      ? "provider.cloudinary_deletes"
      : "provider.cloudinary_delete_failures",
  );
};

export const recordSePayApiUsage = ({ success, transactions = 0 }) => {
  incrementMetric("provider.sepay_api_requests");
  if (!success) {
    incrementMetric("provider.sepay_api_failures");
    return;
  }
  incrementMetric("provider.sepay_api_pages");
  const count = positiveInteger(transactions);
  if (count > 0) incrementMetric("provider.sepay_transactions_received", count);
};

export const recordNetlifyBuildUsage = (outcome) => {
  if (
    !new Set(["scheduled", "coalesced", "triggered", "failed", "skipped"]).has(
      outcome,
    )
  ) {
    throw new Error("Unknown Netlify build outcome");
  }
  incrementMetric(`provider.netlify_build_${outcome}`);
};
