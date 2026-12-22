import { ApiError } from "../api/client";

export const stagingOrigin = "https://htcoachingweb-staging.onrender.com";

type Row = Record<string, unknown>;

export function invalidData() {
  return new ApiError("Dữ liệu staging chưa đúng định dạng của ứng dụng.", 502);
}

export function record(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalidData();
  return value as Row;
}

export function rows(value: unknown) {
  if (!Array.isArray(value)) throw invalidData();
  return value.map(record);
}

// Chỉ giữ dữ liệu đúng hợp đồng của màn hình mobile trong bộ nhớ đệm.
export function result<T>(schema: {
  safeParse: (input: unknown) => { success: true; data: { data: T } } | { success: false };
}, data: unknown) {
  const parsed = schema.safeParse({ success: true, data });
  if (!parsed.success) throw invalidData();
  return parsed.data.data;
}

type Resource = "exercises" | "recipes" | "recipes/categories" | "recipes/areas"
  | `exercises/${string}` | `recipes/detail/${string}`;

export async function getPublic(path: Resource, params?: URLSearchParams) {
  const url = stagingOrigin + "/api/" + path + (params ? "?" + params : "");
  const controller = new AbortController();
  // Sau thời gian tạm nghỉ, máy chủ staging có thể cần hơn 30 giây để trả trang đầu.
  const firstPage = (path === "exercises" || path === "recipes") && params?.get("page") === "1";
  const timeout = setTimeout(() => controller.abort(), firstPage ? 90_000 : 30_000);
  try {
    const response = await fetch(url, {
      method: "GET", credentials: "omit", redirect: "error", signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (response.status === 404) throw new ApiError("Nội dung này hiện chưa có trên staging.", 404);
    if (!response.ok || response.redirected) throw new ApiError("Chưa tải được dữ liệu staging.", response.status);
    const body = record(await response.json().catch(() => null));
    if (body.success !== true) throw invalidData();
    return body;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("Chưa kết nối được staging. Kiểm tra mạng rồi thử lại.");
  } finally {
    clearTimeout(timeout);
  }
}

function pageNumber(value: unknown) {
  if (typeof value === "string" && /^\d+$/.test(value)) value = Number(value);
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw invalidData();
  return value;
}

export function pagination(body: Row) {
  // API web trả page và limit dạng chuỗi với bài tập, dạng số với công thức.
  const info = record(body.pagination);
  const page = pageNumber(info.page);
  const limit = pageNumber(info.limit);
  const total = pageNumber(info.total);
  if (!page || !limit) throw invalidData();
  return { page, limit, total };
}
