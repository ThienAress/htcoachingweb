import { errorEnvelope, mealScanLimitError, type MealScanRequest } from "@htcoaching/contracts";

export const genericError = "Chưa nhận được thông tin hợp lệ. Vui lòng thử lại.";
const connectionError = "Chưa kết nối được. Kiểm tra Wi-Fi hoặc dữ liệu di động rồi thử lại.";
const configError = "Ứng dụng chưa được cấu hình để kết nối. Vui lòng liên hệ HT Coaching.";

export class ApiError extends Error {
  constructor(message = genericError, readonly status = 0, readonly code = "") {
    super(message);
    this.name = "ApiError";
  }
}

export function userMessage(error: unknown, fallback = genericError) {
  return error instanceof ApiError ? error.message : fallback;
}

/** `offline` là không gửi được, `busy` là máy chủ bận hoặc trả lời quá lâu. */
export function causeOf(error: unknown): "offline" | "busy" | "other" {
  if (!(error instanceof ApiError)) return "other";
  if (error.status === 0 && !error.code) return "offline";
  return error.status >= 500 || error.code === "TIMEOUT" ? "busy" : "other";
}

/** Gửi hoặc lưu biểu mẫu chưa xong vì mạng hay máy chủ: phần đã nhập vẫn nằm trên màn. */
export function keptMessage(error: unknown, verb: "gửi" | "lưu") {
  const cause = causeOf(error);
  if (cause === "other") return userMessage(error);
  return `Chưa ${verb} được. Những gì bạn nhập vẫn còn. ` +
    (cause === "offline" ? `Kiểm tra Wi-Fi hoặc dữ liệu di động rồi ${verb} lại.` : `Hãy ${verb} lại sau ít phút.`);
}

export function check<T>(input: { success: true; data: T } | { success: false }) {
  if (!input.success) throw new ApiError("Vui lòng kiểm tra lại thông tin đã nhập.", 400);
  return input.data;
}

type Config = {
  baseUrl: string;
  development: boolean;
  version: string;
  platform: string;
  fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
};

type StreamReader<T> = {
  readStream(response: Response, signal: AbortSignal): Promise<T>;
};

export type ResponseSchema<T> = StreamReader<T> | {
  safeParse: (value: unknown) =>
    | { success: true; data: { success: true; data: T } }
    | { success: false };
};

export type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: object;
  /** `slow`: máy chủ xử lý và cất nhiều bản của ảnh nên cần chờ lâu hơn. */
  photo?: { uri: string; clientKey?: string; scan?: MealScanRequest; slow?: boolean };
  video?: { uri: string; name: string; type: string };
  /** Yêu cầu kèm ảnh chữ ký hoặc bản PDF nên cần chờ lâu hơn. */
  slow?: boolean;
  accessToken?: string;
  signal?: AbortSignal;
};

function apiRoot({ baseUrl, development }: Config) {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new ApiError(configError, 0, "CONFIG");
  }
  const local = development && /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?\/?$/i.test(baseUrl);
  if ((!local && url.protocol !== "https:") || url.username || url.password ||
      url.search || url.hash || url.pathname !== "/" || !url.hostname) {
    throw new ApiError(configError, 0, "CONFIG");
  }
  return url.origin + "/api/v1";
}

async function parse<T>(response: Response, schema: ResponseSchema<T>, scan: boolean): Promise<T> {
  const value: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const result = errorEnvelope.safeParse(value);
    if (result.success) throw new ApiError(result.data.message, response.status, result.data.code);
    if (scan && (response.status === 409 || response.status === 429)) {
      const limit = mealScanLimitError.safeParse(value);
      if (limit.success) throw new ApiError(limit.data.message, response.status, limit.data.code);
    }
    throw new ApiError(genericError, response.status);
  }
  if ("readStream" in schema) throw new ApiError();
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(genericError, response.status);
  return result.data.data;
}

export function createClient(config: Config) {
  const send = config.fetchImpl ?? fetch;
  return async function request<T>(
    path: string,
    schema: ResponseSchema<T>,
    { method = "GET", body, accessToken, photo, video, signal, slow }: RequestOptions = {},
  ): Promise<T> {
    const streaming = "readStream" in schema;
    if (signal?.aborted) throw new ApiError("Đã dừng yêu cầu.");
    const url = apiRoot(config) + path;
    const headers: Record<string, string> = {
      Accept: streaming ? "text/event-stream" : "application/json",
      "x-app-version": config.version, "x-app-platform": config.platform,
    };
    if (path === "/coach-capabilities") {
      headers["X-App-Meal-Features"] = "1";
      headers["X-App-Assistant"] = "1";
      headers["X-App-Coach-Clients"] = "1";
      headers["X-App-F1-Customers"] = "1";
    }
    if (path.startsWith("/ai-conversations/")) headers["X-App-Answer-Feedback"] = "1";
    let payload: FormData | string | undefined;
    if (photo) {
      if (photo.clientKey) headers["Idempotency-Key"] = photo.clientKey;
      // React Native đọc tệp từ URI, không cần nạp toàn bộ ảnh vào JS.
      const file = { uri: photo.uri, name: "meal.jpg", type: "image/jpeg" };
      const form = new FormData() as FormData & { append(key: string, part: typeof file): void };
      form.append("photo", file);
      if (photo.scan) {
        form.append("providerDataUseAccepted", String(photo.scan.providerDataUseAccepted));
        form.append("declaredIngredients", JSON.stringify(photo.scan.declaredIngredients ?? []));
      }
      payload = form;
    } else if (video) {
      const form = new FormData() as FormData & { append(key: string, part: typeof video): void };
      form.append("video", video);
      payload = form;
    } else if (body) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    if (accessToken) headers.Authorization = "Bearer " + accessToken;

    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort);
    let late = false;
    const timeout = setTimeout(() => { late = true; abort(); }, video ? 180_000 : streaming ? 90_000 : photo?.scan ? 75_000 : photo?.slow || slow ? 45_000 : 15_000);
    try {
      const transport = streaming && !config.fetchImpl ? (await import("expo/fetch")).fetch : send;
      if (controller.signal.aborted) throw new ApiError("Đã dừng yêu cầu.");
      const response = await transport(url, {
        method,
        headers,
        body: payload,
        credentials: "omit",
        redirect: "error",
        signal: controller.signal,
      });
      if (streaming && response.ok) return await schema.readStream(response, controller.signal);
      return await parse(response, schema, !!photo?.scan);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(connectionError, 0, late ? "TIMEOUT" : "");
    } finally {
      signal?.removeEventListener("abort", abort);
      clearTimeout(timeout);
    }
  };
}

export type Client = ReturnType<typeof createClient>;
