import { ApiError, createClient } from "../../api/client";
import { devices, fail, ok, pending, profile, settings, tokens } from "../../../tests/fixtures";
import { Session } from "../session";

const google = { provider: "google", body: { clientType: "android", idToken: "g" } } as const;
const expired = () => fail(401, "SESSION_INVALID");

function setup() {
  const fetchImpl = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
  const store = {
    read: jest.fn<Promise<string | null>, []>().mockResolvedValue(null),
    save: jest.fn<Promise<void>, [string]>().mockResolvedValue(undefined),
    clear: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
  };
  const client = createClient({ ...settings, fetchImpl });
  const reason = jest.fn<"foreground" | "background", []>().mockReturnValue("foreground");
  const session = new Session(client, store, reason);
  const calls = (path: string) => fetchImpl.mock.calls.filter(([url]) => String(url).endsWith("/api/v1" + path));
  async function login() {
    fetchImpl.mockResolvedValueOnce(ok(tokens(1))).mockResolvedValueOnce(ok(profile));
    await session.login(google);
    store.read.mockResolvedValue(tokens(1).refreshToken);
  }
  return { session, store, reason, fetchImpl, calls, login };
}

it.each(["user", "trainer", "admin"])("chỉ dùng vai trò %s từ /me, không lấy từ kết quả đăng nhập", async role => {
  const { session, store, fetchImpl, calls } = setup();
  fetchImpl.mockResolvedValueOnce(ok(tokens(1))).mockResolvedValueOnce(ok({ ...profile, role }));
  await session.login(google);
  expect(calls("/me")[0]?.[1]?.headers).toMatchObject({ Authorization: "Bearer " + tokens(1).accessToken });
  expect(session.snapshot()).toEqual({ phase: "active", profile: { ...profile, role } });
  expect(store.save.mock.calls).toEqual([[tokens(1).refreshToken]]);
});

it("hai 401 song song và một 401 cũ trả về muộn chỉ xoay một lần, từng request thử lại đúng một lần", async () => {
  const { login, session, fetchImpl, calls, store, reason } = setup();
  await login();
  reason.mockReturnValue("background");
  const late = pending<Response>();
  fetchImpl.mockResolvedValueOnce(expired()).mockResolvedValueOnce(expired())
    .mockReturnValueOnce(late.promise).mockResolvedValueOnce(ok(tokens(2))).mockResolvedValue(ok({ sessions: devices }));
  const first = session.listDevices();
  const second = session.listDevices();
  const third = session.listDevices();
  await expect(Promise.all([first, second])).resolves.toEqual([devices, devices]);
  late.resolve(expired());
  await expect(third).resolves.toEqual(devices);
  const refreshes = calls("/auth/refresh");
  expect(refreshes).toHaveLength(1);
  expect(JSON.parse(String(refreshes[0]?.[1]?.body))).toEqual({
    refreshToken: tokens(1).refreshToken, reason: "background",
  });
  expect(refreshes[0]?.[1]?.headers).not.toHaveProperty("Authorization");
  expect(calls("/auth/sessions")).toHaveLength(6);
  expect(calls("/auth/sessions")[5]?.[1]?.headers).toMatchObject({ Authorization: "Bearer " + tokens(2).accessToken });
  expect(store.save).toHaveBeenLastCalledWith(tokens(2).refreshToken);
});

it("401 lần hai kết thúc phiên, không lặp", async () => {
  const { login, session, fetchImpl, calls, store } = setup();
  await login();
  fetchImpl.mockResolvedValueOnce(expired()).mockResolvedValueOnce(ok(tokens(2))).mockResolvedValue(expired());
  await expect(session.listDevices()).rejects.toThrow(ApiError);
  expect(calls("/auth/refresh")).toHaveLength(1);
  expect(calls("/auth/sessions")).toHaveLength(2);
  expect(store.clear).toHaveBeenCalledTimes(1);
  expect(session.snapshot().phase).toBe("guest");
});

it.each([401, 403])("REFRESH_INVALID (%i) xóa phiên ngay cả với nhiều yêu cầu", async status => {
  const { login, session, fetchImpl, calls, store } = setup();
  await login();
  fetchImpl.mockResolvedValueOnce(expired()).mockResolvedValueOnce(expired())
    .mockResolvedValueOnce(fail(status, "REFRESH_INVALID"));
  const results = await Promise.allSettled([session.listDevices(), session.listDevices()]);
  expect(results.every(item => item.status === "rejected")).toBe(true);
  expect(calls("/auth/refresh")).toHaveLength(1);
  expect(calls("/auth/sessions")).toHaveLength(2);
  expect(store.clear).toHaveBeenCalledTimes(1);
  expect(session.snapshot().phase).toBe("guest");
});

it("lỗi mạng khi làm mới không tự gửi lại refresh", async () => {
  const { login, session, fetchImpl, calls, store } = setup();
  await login();
  fetchImpl.mockResolvedValueOnce(expired()).mockRejectedValueOnce(new Error());
  await expect(session.listDevices()).rejects.toThrow(ApiError);
  expect(calls("/auth/refresh")).toHaveLength(1);
  expect(store.clear).not.toHaveBeenCalled();
  expect(store.save).toHaveBeenCalledTimes(1);
  expect(session.snapshot()).toEqual({ phase: "active", profile });

  fetchImpl.mockResolvedValueOnce(ok(tokens(2))).mockResolvedValue(ok({ sessions: devices }));
  await expect(Promise.all([session.listDevices(), session.listDevices()])).resolves.toEqual([devices, devices]);
  expect(calls("/auth/refresh")).toHaveLength(2);
  expect(calls("/auth/sessions")).toHaveLength(3);
  for (const [, init] of calls("/auth/sessions").slice(1)) {
    expect(init?.headers).toMatchObject({ Authorization: "Bearer " + tokens(2).accessToken });
  }
  expect(store.save).toHaveBeenLastCalledWith(tokens(2).refreshToken);
});

it("401 muộn cùng đợt mất mạng nhận lỗi kết nối và không tự làm mới lần nữa", async () => {
  const { login, session, fetchImpl, calls, store } = setup();
  await login();
  const late = pending<Response>();
  fetchImpl.mockResolvedValueOnce(expired()).mockReturnValueOnce(late.promise).mockRejectedValueOnce(new Error());
  const first = session.listDevices();
  const second = session.listDevices();
  const message = "Chưa kết nối được. Kiểm tra Wi-Fi hoặc dữ liệu di động rồi thử lại.";
  await expect(first).rejects.toThrow(message);
  late.resolve(expired());
  await expect(second).rejects.toThrow(message);
  expect(calls("/auth/refresh")).toHaveLength(1);
  expect(store.clear).not.toHaveBeenCalled();
});

it.each([429, 500, 503])("làm mới trả %i giữ phiên và thông báo từ máy chủ", async status => {
  const { login, session, fetchImpl, store, calls } = setup();
  await login();
  const code = status === 429 ? "RATE_LIMITED" : "SERVICE_UNAVAILABLE";
  fetchImpl.mockResolvedValueOnce(expired()).mockResolvedValueOnce(fail(status, code));
  await expect(session.listDevices()).rejects.toMatchObject({ status, code, message: "Vui lòng thử lại." });
  expect(session.snapshot().phase).toBe("active");
  expect(store.clear).not.toHaveBeenCalled();
  expect(store.save).toHaveBeenCalledTimes(1);
  expect(calls("/auth/sessions")).toHaveLength(1);
});

it("phản hồi làm mới sai hợp đồng giữ kho và cho phép thử lại", async () => {
  const { login, session, fetchImpl, store } = setup();
  await login();
  fetchImpl.mockResolvedValueOnce(expired()).mockResolvedValueOnce(ok({}));
  await expect(session.listDevices()).rejects.toThrow(ApiError);
  expect(store.clear).not.toHaveBeenCalled();
  expect(session.snapshot().phase).toBe("active");
  fetchImpl.mockResolvedValueOnce(ok(tokens(2))).mockResolvedValueOnce(ok({ sessions: devices }));
  await expect(session.listDevices()).resolves.toEqual(devices);
});

it.each(["500", "mất mạng", "sai DTO"])("thử lại gặp %s vẫn dùng được phiên vừa xoay", async cause => {
  const { login, session, fetchImpl, store, calls } = setup();
  await login();
  fetchImpl.mockResolvedValueOnce(expired()).mockResolvedValueOnce(ok(tokens(2)));
  if (cause === "mất mạng") fetchImpl.mockRejectedValueOnce(new Error());
  else fetchImpl.mockResolvedValueOnce(cause === "500" ? fail(500, "SERVER_ERROR") : ok({}));
  await expect(session.listDevices()).rejects.toThrow(ApiError);
  expect(store.clear).not.toHaveBeenCalled();
  expect(store.save).toHaveBeenLastCalledWith(tokens(2).refreshToken);
  expect(session.snapshot().phase).toBe("active");
  fetchImpl.mockResolvedValueOnce(ok({ sessions: devices }));
  await expect(session.listDevices()).resolves.toEqual(devices);
  expect(calls("/auth/refresh")).toHaveLength(1);
  expect(calls("/auth/sessions")[2]?.[1]?.headers).toMatchObject({ Authorization: "Bearer " + tokens(2).accessToken });
});

it("làm mới trả 401 với mã khác vẫn xóa phiên", async () => {
  const { login, session, fetchImpl, store } = setup();
  await login();
  fetchImpl.mockResolvedValueOnce(expired()).mockResolvedValueOnce(expired());
  await expect(session.listDevices()).rejects.toThrow(ApiError);
  expect(store.clear).toHaveBeenCalledTimes(1);
  expect(session.snapshot().phase).toBe("guest");
});

it("khôi phục gặp 503 cho thử lại, REFRESH_INVALID mới xóa kho", async () => {
  const { session, store, fetchImpl, calls } = setup();
  store.read.mockResolvedValue(tokens(1).refreshToken);
  fetchImpl.mockResolvedValueOnce(fail(503, "SERVICE_UNAVAILABLE")).mockResolvedValueOnce(fail(403, "REFRESH_INVALID"));
  await session.restore();
  expect(session.snapshot()).toEqual({ phase: "unavailable", message: "Vui lòng thử lại." });
  expect(store.clear).not.toHaveBeenCalled();
  await session.restore();
  expect(calls("/auth/refresh")).toHaveLength(2);
  expect(store.clear).toHaveBeenCalledTimes(1);
  expect(session.snapshot().phase).toBe("guest");
});

it("đăng xuất vẫn xóa kho khi làm mới gặp lỗi mạng", async () => {
  const { login, session, store, fetchImpl } = setup();
  await login();
  fetchImpl.mockResolvedValueOnce(expired()).mockRejectedValueOnce(new Error());
  await session.logout();
  expect(store.clear).toHaveBeenCalledTimes(1);
  expect(session.snapshot().phase).toBe("guest");
});

it("khôi phục một lần, xoay refresh trước khi lấy /me", async () => {
  const { session, store, fetchImpl, calls } = setup();
  store.read.mockResolvedValue(tokens(1).refreshToken);
  fetchImpl.mockResolvedValueOnce(ok(tokens(2))).mockResolvedValueOnce(ok(profile));
  await Promise.all([session.restore(), session.restore()]);
  expect(calls("/auth/refresh")).toHaveLength(1);
  expect(calls("/me")).toHaveLength(1);
  expect(session.snapshot()).toEqual({ phase: "active", profile });
});

it("không có phiên thì không gửi gì, /me lỗi tạm thời cho phép thử lại", async () => {
  const { session, fetchImpl, calls } = setup();
  await session.restore();
  expect(session.snapshot().phase).toBe("guest");
  expect(fetchImpl).not.toHaveBeenCalled();
  fetchImpl.mockResolvedValueOnce(ok(tokens(1))).mockRejectedValueOnce(new Error());
  await session.login(google);
  expect(session.snapshot().phase).toBe("unavailable");
  fetchImpl.mockResolvedValueOnce(ok(profile));
  await session.restore();
  expect(calls("/auth/refresh")).toHaveLength(0);
  expect(session.snapshot().phase).toBe("active");
});

it("đăng xuất gọi server, xóa kho cả khi mất mạng và không gửi lại access cũ", async () => {
  const { login, session, store, fetchImpl, calls } = setup();
  await login();
  fetchImpl.mockRejectedValueOnce(new Error("offline"));
  await session.logout();
  expect(calls("/auth/logout")).toHaveLength(1);
  expect(store.clear).toHaveBeenCalledTimes(1);
  expect(session.snapshot().phase).toBe("guest");
  await expect(session.listDevices()).rejects.toThrow(ApiError);
  expect(calls("/auth/sessions")).toHaveLength(0);
});

it("refresh đến sau khi đổi phiên không ghi đè phiên mới", async () => {
  const { login, session, store, fetchImpl, calls } = setup();
  await login();
  const started = pending<void>();
  const refresh = pending<Response>();
  fetchImpl.mockResolvedValueOnce(expired()).mockImplementationOnce(() => {
    started.resolve();
    return refresh.promise;
  });
  const old = expect(session.listDevices()).rejects.toThrow(ApiError);
  await started.promise;
  await session.logout();
  expect(calls("/auth/logout")).toHaveLength(0);
  await login();
  refresh.resolve(ok(tokens(2)));
  await old;
  expect(store.save).toHaveBeenCalledTimes(2);
  expect(store.save).toHaveBeenLastCalledWith(tokens(1).refreshToken);
  expect(session.snapshot().phase).toBe("active");
});

it("kiểm tra đường dẫn, DTO và Bearer cho liên kết Apple và thu hồi phiên", async () => {
  const { session, login, fetchImpl, calls } = setup();
  await login();
  const apple = { clientType: "ios" as const, rawNonce: "n", identityToken: "a" };
  fetchImpl.mockResolvedValueOnce(ok({ linked: true }))
    .mockResolvedValueOnce(ok({ revoked: true }))
    .mockResolvedValueOnce(ok({ revokedCount: 3 }));
  await session.linkApple(apple);
  expect(calls("/auth/identities/apple")[0]?.[1]).toMatchObject({
    method: "POST", credentials: "omit", headers: { Authorization: "Bearer " + tokens(1).accessToken },
  });
  await expect(session.revokeDevice("../me")).rejects.toThrow(ApiError);
  await expect(session.revokeDevice(devices[1]!.id)).resolves.toBe(1);
  await expect(session.revokeDevice(null)).resolves.toBe(3);
  for (const path of ["/auth/sessions/" + devices[1]!.id, "/auth/sessions"]) {
    expect(calls(path)[0]?.[1]).toMatchObject({
      method: "DELETE", credentials: "omit", headers: { Authorization: "Bearer " + tokens(1).accessToken },
    });
  }
});

it("SecureStore không ghi được sau khi xoay thì kết thúc phiên và không gửi lại token", async () => {
  const { login, session, store, fetchImpl, calls } = setup();
  await login();
  store.save.mockRejectedValueOnce(new Error());
  fetchImpl.mockResolvedValueOnce(expired()).mockResolvedValueOnce(ok(tokens(2)));
  await expect(session.listDevices()).rejects.toThrow(ApiError);
  expect(calls("/auth/sessions")).toHaveLength(1);
  expect(store.clear).toHaveBeenCalledTimes(1);
  expect(session.snapshot().phase).toBe("guest");
});

it("khóa giao diện khi xóa kho thất bại và cho thử lại ngay cả khi đã mất access", async () => {
  const { session, login, store, fetchImpl, calls } = setup();
  await login();
  fetchImpl.mockResolvedValueOnce(ok({ loggedOut: true }));
  store.clear.mockRejectedValueOnce(new Error());
  await session.logout();
  expect(session.snapshot().phase).toBe("clearFailed");
  await session.logout();
  expect(session.snapshot().phase).toBe("guest");
  expect(calls("/auth/logout")).toHaveLength(1);
  expect(store.clear).toHaveBeenCalledTimes(2);
});

it("đăng nhập qua trình duyệt đổi mã lấy phiên app, không dùng để xác nhận quản trị viên", async () => {
  const body = { code: "c".repeat(43), codeVerifier: "v".repeat(64), clientType: "ios" } as const;
  const { session, store, fetchImpl, calls } = setup();
  fetchImpl.mockResolvedValueOnce(ok(tokens(1))).mockResolvedValueOnce(ok({ ...profile, role: "admin" }));
  await session.login({ provider: "browser", body });
  expect(JSON.parse(String(calls("/auth/browser")[0]?.[1]?.body))).toEqual(body);
  expect(store.save.mock.calls).toEqual([[tokens(1).refreshToken]]);
  await expect(session.reauthenticate({ provider: "browser", body })).rejects.toThrow("tài khoản quản trị");
  expect(calls("/auth/browser")).toHaveLength(1);
  expect(calls("/auth/reauthentications")).toHaveLength(0);
});
