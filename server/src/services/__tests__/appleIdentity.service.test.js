import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { clearCollections, setupTestDB, teardownTestDB } from "../../__tests__/setup.js";
import AuthIdentity from "../../models/AuthIdentity.js";
import User from "../../models/User.js";
import { linkAppleIdentity, resolveProviderLogin } from "../authIdentity.service.js";

const apple = () => ({
  provider: "apple", subject: randomUUID(), email: "relay@privaterelay.appleid.com",
  emailVerified: true, name: "Học viên Apple",
});

beforeAll(async () => {
  await setupTestDB();
  await Promise.all([AuthIdentity.init(), User.init()]);
});
afterEach(clearCollections);
afterAll(teardownTestDB);

describe("định danh Apple", () => {
  it("lưu email relay lần đầu, chấp nhận đăng nhập sau chỉ có định danh", async () => {
    const input = apple();
    const { user, identity } = await resolveProviderLogin(input);
    expect(user).toMatchObject({ name: input.name, email: input.email, role: "user" });
    expect(identity).toMatchObject({ emailAtLink: input.email, status: "active", userId: user._id });
    const repeat = await resolveProviderLogin({ provider: "apple", subject: input.subject });
    expect(repeat.user.id).toBe(user.id);
    await expect(resolveProviderLogin({ ...input, emailVerified: false })).rejects.toMatchObject({ status: 401 });
    expect(await User.countDocuments()).toBe(1);
  });

  it("từ chối tạo mới khi thiếu email hoặc trùng tài khoản, không tự gộp", async () => {
    const input = apple();
    await expect(resolveProviderLogin({ provider: "apple", subject: input.subject })).rejects.toMatchObject({
      status: 422, code: "APPLE_EMAIL_REQUIRED",
      message: "Không nhận được email từ Apple. Vui lòng đăng nhập bằng Google rồi liên kết Apple trong phần tài khoản.",
    });
    await User.create({ email: input.email, role: "admin" });
    await expect(resolveProviderLogin(input)).rejects.toMatchObject({
      status: 409, code: "ACCOUNT_EXISTS_LINK_REQUIRED",
      message: "Email này đã có tài khoản. Vui lòng đăng nhập bằng Google rồi liên kết Apple trong phần tài khoản.",
    });
    expect(await AuthIdentity.countDocuments()).toBe(0);
    expect(await User.countDocuments()).toBe(1);
  });

  it("liên kết tường minh khi thiếu email, chỉ cho cùng chủ thể và tài khoản lặp lại", async () => {
    const input = { provider: "apple", subject: randomUUID() };
    const first = await User.create({ email: "first@gmail.com" });
    const other = await User.create({ email: "other@gmail.com" });
    const identity = await linkAppleIdentity(first.id, input);
    expect((await linkAppleIdentity(first.id, input)).id).toBe(identity.id);
    for (const [owner, details] of [[other, input], [first, apple()]]) {
      await expect(linkAppleIdentity(owner.id, details)).rejects.toMatchObject({
        status: 409, code: "IDENTITY_ALREADY_LINKED",
      });
    }
    expect((await resolveProviderLogin(input)).user.id).toBe(first.id);
    expect(await AuthIdentity.countDocuments()).toBe(1);
  });
});
