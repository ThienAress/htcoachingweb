import { expect, test } from "@playwright/test";

const openDevices = async (page, role = "user", onSessionRequest) => {
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    if (url.pathname.startsWith("/api/auth/sessions") && onSessionRequest) {
      if (await onSessionRequest(route)) return;
    }
    return route.continue({ headers: { ...req.headers(), "x-e2e-role": role } });
  });
  await page.goto("/account");
  await page.getByRole("button", { name: "Thiết bị đăng nhập", exact: true }).click();
  return page.getByRole("region", { name: "Thiết bị đăng nhập" });
};

const otherDevices = "Đăng xuất các thiết bị khác";

test("thu hồi một phiên và khóa các nút trong lúc gửi", async ({ page }) => {
  const pending = Promise.withResolvers();
  const tab = await openDevices(page, "user", async (route) => {
    if (route.request().method() === "DELETE") await pending.promise;
  });
  const current = tab.getByRole("listitem").filter({ hasText: "Thiết bị này" });
  await expect(current.getByRole("button")).toHaveCount(0);
  const signOut = tab.getByRole("button", { name: /Đăng xuất Safari/ });
  await signOut.click();
  try {
    await expect(signOut).toBeDisabled();
    await expect(signOut).toHaveAttribute("aria-busy", "true");
    await expect(tab.getByRole("button", { name: otherDevices })).toBeDisabled();
  } finally {
    pending.resolve();
  }
  await expect(page.getByText("Đã đăng xuất 1 thiết bị.")).toBeVisible();
  await expect(tab.getByRole("listitem")).toHaveCount(2);
  await expect(tab.getByText("Safari · iPhone")).toHaveCount(0);
  await expect(current).toBeVisible();
});

test("hủy rồi xác nhận đăng xuất mọi thiết bị khác", async ({ page }) => {
  const tab = await openDevices(page, "trainer");
  const all = tab.getByRole("button", { name: otherDevices });
  await all.click();
  const modal = page.getByRole("alertdialog");
  await expect(modal).toBeVisible();
  await modal.getByRole("button", { name: "Hủy" }).click();
  await expect(tab.getByRole("listitem")).toHaveCount(3);
  await expect(all).toBeFocused();
  await all.click();
  await modal.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page.getByText("Đã đăng xuất 2 thiết bị.")).toBeVisible();
  await expect(tab.getByRole("listitem")).toHaveCount(1);
  await expect(tab.getByText("Thiết bị này")).toBeVisible();
  await expect(all).toHaveCount(0);
});

test("có thể thử lại sau lỗi tải và nhận lỗi đăng xuất bằng tiếng Việt", async ({ page }) => {
  let failed = false;
  const tab = await openDevices(page, "admin", async (route) => {
    if (!failed || route.request().method() === "DELETE") {
      failed = true;
      await route.fulfill({ status: 503, json: { success: false, message: "server error" } });
      return true;
    }
  });
  await expect(tab.getByRole("alert")).toBeVisible();
  await tab.getByRole("button", { name: "Thử lại" }).click();
  await expect(tab.getByRole("listitem")).toHaveCount(3);
  const signOut = tab.getByRole("button", { name: /Đăng xuất Safari/ });
  await signOut.click();
  await expect(page.getByText("Hệ thống đang bận. Bạn vui lòng thử lại sau ít phút.")).toBeVisible();
  await expect(tab.getByRole("listitem")).toHaveCount(3);
  await expect(signOut).toBeEnabled();
  await expect(page.getByText("server error")).toHaveCount(0);
});

for (const width of [360, 390, 420, 1280, 1440]) {
  test("bố cục thiết bị ở " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    const tab = await openDevices(page);
    await expect(tab.getByText("Thiết bị này")).toBeVisible();
    const layout = await tab.evaluate((section) => ({
      overflow: section.scrollWidth - section.clientWidth,
      targets: [...section.querySelectorAll("button")].map((button) => button.offsetHeight),
    }));
    expect(layout.overflow).toBeLessThanOrEqual(1);
    expect(layout.targets.length).toBe(3);
    expect(Math.min(...layout.targets)).toBeGreaterThanOrEqual(44);
  });
}
