import { expect, test } from "@playwright/test";

const preview = {
  walletBalance: 75000,
  packages: [{ package: "Gói tập cá nhân", sessions: 6 }],
  fitnessPlus: { planTitle: "Gói năm", endDate: "2027-04-12T18:00:00.000Z" },
  deletedGroups: [
    "Hồ sơ cá nhân, liên kết đăng nhập và phiên trên mọi thiết bị",
    "Lịch tập, điểm danh, giáo án, dữ liệu sức khoẻ và dinh dưỡng",
    "Hồ sơ đánh giá đã liên kết và ảnh, video huấn luyện thuộc diện xoá",
    "Hội thoại, ghi nhớ của trợ lý, thông báo và tuỳ chọn nhận tin",
  ],
  retainedGroups: [
    "Đơn hàng", "Hợp đồng", "Yêu cầu nạp tiền", "Hồ sơ ví", "Giao dịch ví", "Giao dịch ngân hàng",
    "Hồ sơ gói HT Fitness+", "Hồ sơ gói dành cho huấn luyện viên", "Nhật ký kiểm tra", "Lịch sử chuyển huấn luyện viên",
  ],
  requiresRecentLogin: false,
};

async function openAccount(page, { role = "user", onPreview, onDelete } = {}) {
  let deleted = false;
  await page.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (!url.pathname.startsWith("/api/") || req.method() === "OPTIONS") return route.continue();
    if (url.pathname === "/api/v1/me/deletion-preview") {
      if (onPreview) return onPreview(route);
      return route.fulfill({ json: { success: true, data: preview } });
    }
    if (url.pathname === "/api/v1/me" && req.method() === "DELETE") {
      if (onDelete && await onDelete(route)) return;
      deleted = true;
      return route.fulfill({ json: { success: true, data: { deleted: true } } });
    }
    if (url.pathname === "/api/auth/logout") return route.fulfill({ json: { success: true } });
    if (deleted) return route.continue();
    return route.continue({ headers: { ...req.headers(), "x-e2e-role": role } });
  });
  await page.goto("/account");
}

const empty = { ...preview, walletBalance: 0, packages: [], fitnessPlus: null };
const seen = ({ walletBalance, packages, fitnessPlus }) => ({ walletBalance, packages, fitnessPlus });
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const removal = page => page.getByRole("region", { name: "Xoá tài khoản" });
const accept = "Tôi chấp nhận mất các quyền lợi trên";

async function openDeletion(page, options) {
  await openAccount(page, options);
  await button(page, "Xoá tài khoản").click();
  return removal(page);
}

async function submit(page, label) {
  await button(removal(page), label).click();
  await button(page.getByRole("alertdialog"), "Xoá vĩnh viễn").click();
}

test("xác nhận, huỷ, xác nhận lại, khoá nút và về trang chủ khi đã đăng xuất", async ({ page }) => {
  const pending = Promise.withResolvers();
  const requests = [];
  const panel = await openDeletion(page, {
    onDelete: async route => {
      requests.push({
        body: route.request().postDataJSON(),
        hasCsrf: Boolean(route.request().headers()["x-csrf-token"]),
      });
      await pending.promise;
    },
  });
  await button(panel, accept).click();
  const modal = page.getByRole("alertdialog");
  await expect(modal).toBeVisible();
  await button(modal, "Huỷ").click();
  await expect(button(panel, accept)).toBeFocused();
  expect(requests).toHaveLength(0);
  await submit(page, accept);
  try {
    await expect(button(panel, "Đang xoá tài khoản…")).toBeDisabled();
    await expect.poll(() => requests.length).toBe(1);
    expect(requests).toEqual([{ body: { confirm: true, acknowledgedLosses: true, seenLosses: seen(preview) }, hasCsrf: true }]);
  } finally {
    pending.resolve();
  }
  await expect(page).toHaveURL("http://127.0.0.1:4174/");
  await expect(page.getByText("Đăng nhập", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("E2E Client", { exact: true })).toHaveCount(0);
});

test("hết thời gian xác nhận chỉ cho đăng xuất và đăng nhập lại", async ({ page }) => {
  const panel = await openDeletion(page, {
    onDelete: async route => {
      await route.fulfill({ status: 403, json: { success: false, code: "REAUTH_REQUIRED" } });
      return true;
    },
  });
  await submit(page, accept);
  await expect(panel.getByRole("alert")).toContainText("đăng xuất và đăng nhập lại");
  await expect(button(panel, accept)).toHaveCount(0);
  await expect(button(panel, "Đăng xuất")).toBeVisible();
});

test("lỗi khi tải, phát sinh quyền lợi rồi xác nhận lại theo số liệu mới", async ({ page }) => {
  let reads = 0;
  const requests = [];
  const panel = await openDeletion(page, {
    onPreview: route => {
      reads += 1;
      if (reads === 1) return route.fulfill({ status: 503, json: { success: false } });
      return route.fulfill({ json: { success: true, data: reads === 2 ? empty : preview } });
    },
    onDelete: async route => {
      requests.push(route.request().postDataJSON());
      if (requests.length === 1) {
        await route.fulfill({ status: 409, json: { success: false, code: "DELETION_LOSS_NOT_ACKNOWLEDGED" } });
        return true;
      }
      await route.fulfill({ status: 503, json: { success: false, message: "server error" } });
      return true;
    },
  });
  await button(panel, "Thử lại").click();
  await submit(page, "Tiếp tục xoá tài khoản");
  await expect(panel.getByText(/75\.000/)).toBeVisible();
  await submit(page, accept);
  await expect(panel.getByRole("alert")).toContainText("Hệ thống đang bận");
  await expect(button(panel, accept)).toBeEnabled();
  expect(requests).toEqual([
    { confirm: true, acknowledgedLosses: false, seenLosses: seen(empty) },
    { confirm: true, acknowledgedLosses: true, seenLosses: seen(preview) },
  ]);
});

for (const role of ["admin", "trainer"]) {
  test("ẩn mục xoá tài khoản cho " + role, async ({ page }) => {
    await openAccount(page, { role });
    await expect(button(page, "Thiết bị đăng nhập")).toBeVisible();
    await expect(button(page, "Xoá tài khoản")).toHaveCount(0);
  });
}

for (const width of [360, 390, 420, 1280, 1440]) {
  test("bố cục xác nhận xoá ở " + width + "px", async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const panel = await openDeletion(page);
    await expect(button(panel, accept)).toBeVisible();
    const layout = await panel.evaluate(section => ({
      overflow: section.scrollWidth - section.clientWidth,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      height: section.querySelector("button").offsetHeight,
      groups: Array.from(section.querySelectorAll("h3")).map(el => el.getBoundingClientRect().top),
    }));
    expect(layout.overflow).toBeLessThanOrEqual(1);
    expect(layout.pageOverflow).toBeLessThanOrEqual(1);
    expect(layout.height).toBeGreaterThanOrEqual(44);
    expect(layout.groups).toHaveLength(3);
    if (width >= 1280) expect(layout.groups[1]).toEqual(layout.groups[2]);
    else expect(layout.groups[2]).toBeGreaterThan(layout.groups[1]);
    const heading = panel.getByRole("heading", { name: "Xoá tài khoản" });
    await expect(heading).toBeInViewport();
    expect((await heading.boundingBox()).y).toBeGreaterThanOrEqual(80);
    if (width === 390 || width === 1440) {
      await page.screenshot({ path: testInfo.outputPath("account-" + width + ".png"), animations: "disabled" });
    }
    const trigger = button(panel, accept);
    await trigger.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect(trigger).toBeInViewport({ ratio: 1 });
    const clickable = () => trigger.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return [0.1, 0.5, 0.9].every(ratio =>
        el.contains(document.elementFromPoint(rect.left + rect.width * ratio, rect.top + rect.height / 2)));
    });
    await expect.poll(clickable).toBe(true);
    if (width === 390) {
      await page.screenshot({ path: testInfo.outputPath("action-" + width + ".png"), animations: "disabled" });
    }
    await button(panel, accept).click();
    const modal = page.getByRole("alertdialog");
    await expect(button(modal, "Xoá vĩnh viễn")).toBeInViewport();
    const overflow = await modal.evaluate(element => element.scrollWidth - element.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}
