import { meResponse } from "@htcoaching/contracts";
import { fail, ok, profile, response, settings } from "../../../tests/fixtures";
import { ApiError, createClient, genericError } from "../client";

const fetchImpl = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
const request = createClient({ ...settings, fetchImpl });

beforeEach(() => {
  fetchImpl.mockReset();
  fetchImpl.mockResolvedValue(ok(profile));
});

it("GET v1 chỉ dùng Bearer, không cookie, giữ phiên bản và parse DTO", async () => {
  const accessToken = "a".repeat(8);
  await expect(request("/me", meResponse, { accessToken })).resolves.toEqual(profile);
  expect(fetchImpl).toHaveBeenCalledWith(settings.baseUrl + "/api/v1/me", expect.objectContaining({
    method: "GET",
    credentials: "omit",
    headers: expect.objectContaining({ Authorization: "Bearer " + accessToken, "x-app-version": settings.version, "x-app-platform": "ios" }),
  }));
  expect(fetchImpl.mock.calls[0]?.[1]?.headers).not.toHaveProperty("Cookie");
});

it("POST công khai không gửi thông tin xác thực tự động", async () => {
  const send = createClient({ ...settings, baseUrl: settings.baseUrl + "/", fetchImpl });
  await send("/me", meResponse, { method: "POST", body: { value: 1 } });
  const [url, options] = fetchImpl.mock.calls[0]!;
  expect(url).toBe(settings.baseUrl + "/api/v1/me");
  expect(options).toMatchObject({ method: "POST", credentials: "omit", body: JSON.stringify({ value: 1 }) });
  expect(options?.headers).not.toHaveProperty("Authorization");
});

it.each(["localhost", "127.0.0.1", "10.0.2.2"])("chỉ cho HTTP tới %s ở bản dev", async (host) => {
  const baseUrl = "http://" + host + ":5000";
  const dev = createClient({ ...settings, baseUrl, development: true, fetchImpl });
  await dev("/me", meResponse);
  await expect(createClient({ ...settings, baseUrl, fetchImpl })("/me", meResponse)).rejects.toThrow(ApiError);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

it.each([
  "", "api.example.invalid", "http://example.invalid", "http://localhost.example.invalid",
  "http://localhost@evil.invalid", "https://name@example.invalid", "ftp://localhost", "https://example.invalid/?x",
])("từ chối địa chỉ không an toàn trước khi gửi", async baseUrl => {
  const send = createClient({ ...settings, baseUrl, development: true, fetchImpl });
  await expect(send("/me", meResponse)).rejects.toThrow(ApiError);
  expect(fetchImpl).not.toHaveBeenCalled();
});

it("ẩn lỗi parse và chi tiết hạ tầng, giữ nguyên thông báo lỗi v1", async () => {
  const message = "Hãy dùng tài khoản đã liên kết.";
  fetchImpl.mockResolvedValueOnce(fail(409, "ACCOUNT_EXISTS_LINK_REQUIRED", message));
  await expect(request("/me", meResponse)).rejects.toMatchObject({ message, code: "ACCOUNT_EXISTS_LINK_REQUIRED" });
  for (const bad of [ok({ ...profile, role: "unknown" }), response(503, "gateway"), response(200, null)]) {
    fetchImpl.mockResolvedValueOnce(bad);
    await expect(request("/me", meResponse)).rejects.toMatchObject({ message: genericError });
  }
  fetchImpl.mockRejectedValueOnce(new Error("internal network error"));
  await expect(request("/me", meResponse)).rejects.toThrow(ApiError);
});

it("hủy request quá thời gian, dọn timer", async () => {
  jest.useFakeTimers();
  try {
    fetchImpl.mockImplementationOnce((_, options) => new Promise((_, reject) => {
      options?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    const check = expect(request("/me", meResponse)).rejects.toThrow(ApiError);
    jest.advanceTimersByTime(30_000);
    await check;
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});

it("quá giờ được đánh dấu riêng để màn không báo nhầm là mất mạng", async () => {
  jest.useFakeTimers();
  try {
    fetchImpl.mockImplementationOnce((_, options) => new Promise((_, reject) => {
      options?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    }));
    const check = expect(request("/me", meResponse)).rejects.toMatchObject({ status: 0, code: "TIMEOUT" });
    jest.advanceTimersByTime(30_000);
    await check;
    fetchImpl.mockRejectedValueOnce(new TypeError("Network request failed"));
    await expect(request("/me", meResponse)).rejects.toMatchObject({ status: 0, code: "" });
  } finally {
    jest.useRealTimers();
  }
});
