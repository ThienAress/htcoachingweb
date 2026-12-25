import { randomUUID } from "node:crypto";
import { administrator, checkin, coachMember, credentials, history, order, trainer } from "../../../tests/coachFixtures";
import { fail, ok, pending } from "../../../tests/fixtures";
import type { Session } from "../../auth/session";
import { ApiError } from "../client";

const edit = { note: "Thở đều" };
const create = { orderId: order.id, clientRequestId: randomUUID(), muscle: "Chân", ...edit };
const table: [string, string, (session: Session) => Promise<unknown>, unknown, unknown][] = [
  ["GET", "/orders/checkin-options?search=An+%26+Mai", s => s.checkins.options("An & Mai"), undefined, [order]],
  ["GET", "/check-ins?page=1&limit=5&search=An&month=12&year=2026",
    s => s.checkins.history({ page: 1, limit: 5, search: "An", month: 12, year: 2026 }), undefined, history],
  ["POST", "/check-ins", s => s.checkins.create(create), create, { checkin, idempotentReplay: false }],
  ["PUT", "/check-ins/" + checkin.id, s => s.checkins.edit(checkin.id, edit), edit, checkin],
  ["DELETE", "/check-ins/" + checkin.id, s => s.checkins.remove(checkin.id), undefined, { refundedSessions: 1 }],
];

it.each(table)("%s %s gửi Bearer và chỉ nhận đúng hợp đồng", async (method, path, run, body, dto) => {
  const { fetchImpl, session } = coachMember();
  await session.restore();
  fetchImpl.mockResolvedValueOnce(ok({ _id: "x" })).mockResolvedValueOnce(ok(dto));
  await expect(run(session)).rejects.toThrow(ApiError);
  await expect(run(session)).resolves.toEqual(dto);
  expect(fetchImpl).toHaveBeenLastCalledWith(path, method, body, expect.objectContaining({ Authorization: "Bearer a1" }));
});

it("đọc quyền, từ chối DTO thừa và kiểm tra ID cùng bộ lọc trước khi gửi", async () => {
  const { session, capabilities, fetchImpl } = coachMember();
  await session.restore();
  await expect(session.checkins.capabilities()).resolves.toEqual(trainer);
  capabilities.mockResolvedValueOnce(ok({ ...trainer, email: "x" }));
  await expect(session.checkins.capabilities()).rejects.toThrow(ApiError);
  await expect(session.checkins.remove("../")).rejects.toThrow(ApiError);
  await expect(session.checkins.edit(checkin.id, {})).rejects.toThrow(ApiError);
  await expect(session.checkins.create({ ...create, clientRequestId: "" })).rejects.toThrow(ApiError);
  await expect(session.checkins.history({ page: 1, limit: 101 })).rejects.toThrow(ApiError);
  expect(fetchImpl).not.toHaveBeenCalled();
});

it.each(["google", "apple"] as const)("xác thực lại %s trong phiên quản trị và chờ lưu xong trước khi xóa", async provider => {
  const { session, store, fetchImpl } = coachMember(administrator);
  await session.restore();
  const proof = provider === "google"
    ? { provider, idToken: randomUUID(), nonce: randomUUID() }
    : { provider, identityToken: randomUUID(), rawNonce: randomUUID() };
  const login = proof.provider === "google"
    ? { provider: proof.provider, body: { clientType: "ios" as const, idToken: proof.idToken, nonce: proof.nonce } }
    : { provider: proof.provider, body: { clientType: "ios" as const, identityToken: proof.identityToken,
      rawNonce: proof.rawNonce, authorizationCode: randomUUID() } };
  const started = pending<void>();
  const saved = pending<void>();
  store.save.mockImplementationOnce(() => { started.resolve(); return saved.promise; });
  fetchImpl.mockResolvedValueOnce(ok(credentials("admin", 2))).mockResolvedValueOnce(ok({ refundedSessions: 1 }));
  const replacing = session.reauthenticate(login);
  await started.promise;
  expect(fetchImpl).toHaveBeenCalledWith("/auth/reauthentications", "POST", proof,
    expect.objectContaining({ Authorization: "Bearer a1" }));
  const removing = session.checkins.remove(checkin.id);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  saved.resolve();
  await replacing;
  await removing;
  expect(fetchImpl).toHaveBeenLastCalledWith("/check-ins/" + checkin.id, "DELETE", undefined,
    expect.objectContaining({ Authorization: "Bearer a2" }));
});

it("thu hồi phiên quản trị trả về muộn khi người dùng đã đăng xuất", async () => {
  const { session, store, fetchImpl } = coachMember(administrator);
  await session.restore();
  const delayed = pending<Response>();
  fetchImpl.mockReturnValueOnce(delayed.promise).mockResolvedValue(ok({ loggedOut: true }));
  const verify = session.reauthenticate({
    provider: "google", body: { idToken: randomUUID(), clientType: "ios", nonce: randomUUID() },
  });
  await session.logout();
  delayed.resolve(ok(credentials("admin", 2)));
  await expect(verify).rejects.toMatchObject({ status: 401 });
  expect(fetchImpl).toHaveBeenLastCalledWith("/auth/logout", "POST", undefined,
    expect.objectContaining({ Authorization: "Bearer a2" }));
  expect(store.save).toHaveBeenCalledTimes(1);
  expect(session.snapshot().phase).toBe("guest");
});

it("403 xác thực lại không tự làm mới, đổi người hoặc xóa dữ liệu thiết bị", async () => {
  const { session, store, fetchImpl } = coachMember(administrator);
  await session.restore();
  fetchImpl.mockResolvedValueOnce(fail(403, "REAUTH_REQUIRED"))
    .mockResolvedValueOnce(fail(403, "REAUTH_ACCOUNT_MISMATCH"));
  await expect(session.checkins.remove(checkin.id)).rejects.toMatchObject({ code: "REAUTH_REQUIRED" });
  await expect(session.reauthenticate({
    provider: "google", body: { idToken: randomUUID(), clientType: "ios", nonce: randomUUID() },
  })).rejects.toMatchObject({ code: "REAUTH_ACCOUNT_MISMATCH" });
  expect(store.save).toHaveBeenCalledTimes(1);
  expect(store.clear).not.toHaveBeenCalled();
  expect(session.snapshot().phase).toBe("active");
});
