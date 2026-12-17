import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { clearCollections, setupTestDB, teardownTestDB } from "../../__tests__/setup.js";
import User from "../../models/User.js";
import { safeLog } from "../../utils/safeLogger.js";
import { claimPendingTrainerGrantForUser } from "../trainerSubscriptionGrant.service.js";
import { verifyGoogleLogin } from "../googleLogin.service.js";

vi.mock("../trainerSubscriptionGrant.service.js", () => ({
  claimPendingTrainerGrantForUser: vi.fn(),
}));

const email = "admin-list@example.invalid";
const profile = {
  id: "google-role-test",
  displayName: "Người dùng thử",
  emails: [{ value: email, verified: true }],
  photos: [{ value: "avatar.jpg" }],
};

const login = async (input = profile) => {
  const done = vi.fn();
  await verifyGoogleLogin(null, null, input, done);
  expect(done).toHaveBeenCalledTimes(1);
  return done.mock.calls[0];
};

beforeAll(setupTestDB);
beforeEach(() => {
  vi.stubEnv("ADMIN_EMAIL", "other@example.invalid, " + email.toUpperCase());
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  claimPendingTrainerGrantForUser.mockReset();
  await clearCollections();
});
afterAll(teardownTestDB);

describe("đăng nhập Google", () => {
  it("luôn tạo tài khoản thường dù email trùng danh sách quản trị", async () => {
    const [error, user] = await login();
    expect(error).toBeNull();
    expect(user).toMatchObject({
      name: profile.displayName, email, avatar: "avatar.jpg", role: "user",
    });
    expect((await User.findById(user._id)).role).toBe("user");
    expect(claimPendingTrainerGrantForUser).toHaveBeenCalledWith(user);
  });

  it.each(["user", "trainer", "admin"])("giữ quyền %s của tài khoản đã có", async (role) => {
    if (role === "admin") vi.stubEnv("ADMIN_EMAIL", "");
    const saved = await User.create({ email, name: "Tên cũ", role });
    const [error, user] = await login();
    expect(error).toBeNull();
    expect(user.id).toBe(saved.id);
    expect(user.role).toBe(role);
    expect((await User.findById(saved._id)).role).toBe(role);
    expect(claimPendingTrainerGrantForUser).toHaveBeenCalledWith(user);
  });

  it.each([
    { emails: [] },
    { emails: [{ value: email, verified: false }] },
    { emails: [{ value: email }] },
    { emails: [{ verified: true }] },
  ])(
    "từ chối email thiếu hoặc chưa xác thực (%#)", async ({ emails }) => {
      const result = await login({ ...profile, emails });
      expect(result).toEqual([null, false, { message: "Email Google chưa được xác thực" }]);
      expect(await User.countDocuments()).toBe(0);
      expect(claimPendingTrainerGrantForUser).not.toHaveBeenCalled();
    },
  );

  it("vẫn cho đăng nhập nếu không nhận được gói huấn luyện viên đang chờ", async () => {
    vi.spyOn(safeLog, "error").mockImplementation(() => {});
    claimPendingTrainerGrantForUser.mockRejectedValueOnce(new Error("failed"));
    const [error, user] = await login();
    expect(error).toBeNull();
    expect(user.role).toBe("user");
    expect(safeLog.error).toHaveBeenCalledTimes(1);
  });
});
