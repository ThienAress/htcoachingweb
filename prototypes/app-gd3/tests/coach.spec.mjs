import { test, expect } from "@playwright/test";
import { phone, action, button, at, open, configure, transition } from "./mobile.mjs";

const start = (page, name = "Minh Quân") => button(page, "Check-in cho " + name);
const row = (page, name = "Minh Quân") => phone(page).locator(".hc-row").filter({ hasText: name });
const group = (page, name) => page.getByRole("group", { name: "Nhóm cơ" }).getByRole("button", { name });
const search = page => page.getByRole("textbox", { name: "Tìm khách theo tên" });
const note = page => page.getByRole("textbox", { name: /Ghi chú/ });
const network = (page, online) => configure(page, "Mạng", online ? "Có mạng" : "Mất mạng");

async function prepare(page) {
  await start(page).tap();
  await at(page, "h02-confirm");
  await group(page, "Chân").tap();
}

async function history(page) {
  await transition(page, "hc-history", "h04-data");
}

async function expectSingle(page) {
  await expect(row(page)).toHaveCount(1);
  await expect(row(page)).toContainText("09:32 · Chân · còn 2 buổi");
  await expect(phone(page).locator(".sec-head").first()).toContainText("2 buổi");
}

test.beforeEach(async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
});

test.describe("Mobile F-T2", () => {
  test("three taps to check in, persistent action and edit without another debit", async ({ page }) => {
    await page.clock.install();
    await open(page, "h01-data");
    await expect(row(page)).toContainText("09:30 · còn 3 buổi");
    await page.evaluate(() => {
      window.taps = 0;
      document.addEventListener("touchstart", () => window.taps++);
    });
    await start(page).tap();
    await at(page, "h02-confirm");
    const submit = button(page, "Check-in");
    await expect(submit).toBeDisabled();
    await expect(submit).toHaveAccessibleDescription("Chọn ít nhất một nhóm cơ.");
    await group(page, "Chân").tap();
    await expect(group(page, "Chân")).toHaveAttribute("aria-pressed", "true");
    await expect(submit).toBeEnabled();
    await expect(page.getByText("Chọn ít nhất một nhóm cơ.")).toBeHidden();
    await submit.tap();
    await at(page, "h03-done");
    expect(await page.evaluate(() => window.taps)).toBe(3);
    await expect(row(page)).toContainText("09:30 · còn 2 buổi");
    await expect(row(page)).toContainText("Đã check-in");
    await page.clock.fastForward(4100);
    await expect(phone(page).locator(".ht-toast")).toContainText("Đã check-in cho Minh Quân · còn 2 buổi");
    await transition(page, "hc-edit", "h02-confirm");
    await expect(group(page, "Chân")).toHaveAttribute("aria-pressed", "true");
    const message = "Tốt <em>lắm</em> & đều\nThêm một hiệp.";
    await note(page).fill(message);
    await button(page, "Lưu thay đổi").tap();
    await at(page, "h01-data");
    await expect(row(page)).toContainText("còn 2 buổi");
    await history(page);
    await expectSingle(page);
    await row(page).tap();
    await at(page, "h05-hlv");
    await expect(phone(page)).toContainText(message);
    await expect(phone(page).locator("em")).toHaveCount(0);
    await expect(button(page, "Xóa check-in")).toHaveCount(0);
    await button(page, "Sửa check-in").tap();
    await expect(note(page)).toHaveValue(message);
    await group(page, "Bụng").tap();
    await button(page, "Lưu thay đổi").tap();
    await at(page, "h05-hlv");
    await expect(phone(page)).toContainText("Chân, Bụng");
    await expect(phone(page)).toContainText("2 buổi");
    await button(page, "Quay lại").tap();
    await expect(row(page)).toContainText("09:32 · Chân, Bụng · còn 2 buổi");
    await transition(page, "hc-list", "h01-data");
    await expect(row(page)).toContainText("còn 2 buổi");
  });

  test("search, cancellation, last session and finding an expired package", async ({ page }) => {
    await open(page, "h01-data");
    await expect(row(page, "Thanh Mai")).toHaveCount(0);
    await search(page).fill("mAi");
    await at(page, "h01-search");
    await expect(phone(page).locator(".sec-head")).toContainText("2 khách");
    await expect(row(page, "Thanh Mai")).toContainText("Gói chưa được xác nhận. Liên hệ admin.");
    await expect(start(page, "Thanh Mai")).toHaveCount(0);
    await search(page).fill('"><b>');
    await expect(phone(page)).toContainText("Không tìm thấy khách nào.");
    await search(page).fill("ngoc");
    await expect(phone(page).locator(".hc-row")).toHaveCount(1);
    await start(page, "Ngọc Mai").tap();
    await at(page, "h02-last-session");
    await expect(button(page, "Check-in buổi cuối")).toBeDisabled();
    await expect(phone(page).locator(".hc-chips .is-on")).toHaveCount(0);
    await group(page, "Tay").tap();
    await button(page, "Hủy").tap();
    await expect(start(page, "Ngọc Mai")).toBeFocused();
    await expect(row(page, "Ngọc Mai")).toContainText("còn 1 buổi");
    await start(page, "Ngọc Mai").tap();
    await group(page, "Bụng").tap();
    await button(page, "Check-in buổi cuối").tap();
    await at(page, "h03-done");
    await expect(row(page, "Ngọc Mai")).toHaveCount(0);
    await search(page).fill("NGỌC");
    await expect(row(page, "Ngọc Mai")).toContainText("Gói đã hết buổi. Liên hệ admin.");
    await expect(start(page, "Ngọc Mai")).toHaveCount(0);
    await button(page, "Xóa ô tìm").tap();
    await at(page, "h01-data");
    await expect(phone(page).locator(".hc-row")).toHaveCount(4);
  });

  test("a second session is distinct from a retry", async ({ page }) => {
    await open(page, "h01-data");
    await row(page, "Lan Anh").tap();
    await at(page, "h02-already-today");
    await expect(button(page, "Vẫn check-in")).toBeDisabled();
    await expect(phone(page)).toContainText("07:05");
    await group(page, "Ngực").tap();
    await button(page, "Vẫn check-in").tap();
    await at(page, "h03-done");
    await expect(row(page, "Lan Anh")).toContainText("còn 6 buổi");
    await history(page);
    const today = phone(page).locator('.sec-head:has-text("Hôm nay · 15/12") + .hc-list');
    const lan = today.locator(".hc-row").filter({ hasText: "Lan Anh" });
    await expect(lan).toHaveCount(2);
    await expect(lan.first()).toContainText("09:32 · Ngực · còn 6 buổi");
    await expect(lan.last()).toContainText("07:05 · Ngực, Tay · còn 7 buổi");
  });

  test("offline submission waits and reconnection delivers exactly once", async ({ page }) => {
    await open(page, "h01-data");
    await network(page, false);
    await at(page, "h01-offline");
    await prepare(page);
    await expect(phone(page).locator(".ht-netbar")).toHaveText("Đang mất mạng");
    await transition(page, "hc-submit", "h01-offline");
    await expect(row(page)).toContainText("Chờ mạng");
    await expect(row(page)).toContainText("còn 3 buổi");
    await network(page, true);
    await at(page, "h03-done");
    await expect(row(page)).toContainText("còn 2 buổi");
    await expect(phone(page).locator(".ht-toast")).toContainText("Đã check-in cho Minh Quân");
    await network(page, false);
    await network(page, true);
    await history(page);
    await expectSingle(page);
  });

  test("double tap commits one request only", async ({ page }) => {
    await open(page, "h01-data");
    await prepare(page);
    const submit = button(page, "Check-in");
    await submit.scrollIntoViewIfNeeded();
    const box = await submit.boundingBox();
    const tap = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await tap();
    await tap();
    await at(page, "h03-done");
    await history(page);
    await expectSingle(page);
  });

  test("rejection leaves balance and history intact", async ({ page }) => {
    await open(page, "h01-data");
    await configure(page, "Gửi check-in", "Máy chủ từ chối");
    await prepare(page);
    await transition(page, "hc-submit", "h02-rejected");
    await expect(page.getByRole("alertdialog")).toHaveAccessibleName("Chưa check-in được cho Minh Quân");
    await button(page, "Đã hiểu").tap();
    await at(page, "h01-data");
    await expect(row(page)).toContainText("còn 3 buổi");
    await history(page);
    await expect(row(page)).toHaveCount(0);
  });

  test("admin opens the detail, cancels, then deletes and refunds once", async ({ page }) => {
    await open(page, "h01-data");
    await configure(page, "Loại tài khoản", "Admin");
    await expect(phone(page)).toContainText("Thứ Hai, 15/12 · Quốc Huy");
    await prepare(page);
    await transition(page, "hc-submit", "h03-done");
    await history(page);
    await expect(phone(page)).toHaveAttribute("data-account", "admin");
    await row(page).tap();
    await at(page, "h05-admin-delete");
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    const remove = button(page, "Xóa check-in");
    await remove.tap();
    await button(page, "Giữ lại").tap();
    await expect(remove).toBeFocused();
    await remove.tap();
    await button(page, "Đăng nhập lại để xóa").tap();
    await at(page, "h04-data");
    await expect(phone(page).locator(".ht-toast")).toHaveText("Đã xóa check-in. Minh Quân được hoàn lại 1 buổi.");
    await expect(row(page)).toHaveCount(0);
    await page.goBack();
    await at(page, "h04-data");
    await expect(row(page)).toHaveCount(0);
    await transition(page, "hc-list", "h01-data");
    await expect(row(page)).toContainText("còn 3 buổi");
    await transition(page, "hc-profile", "h06-admin");
    await action(page, "hc-admin").tap();
    await expect(phone(page).locator(".ht-toast")).toContainText("website");
  });

  test("direct forms and dialogs use board defaults, Esc restores focus", async ({ page }) => {
    await open(page, "h05-admin-delete");
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(button(page, "Xóa check-in")).toBeFocused();
    await open(page, "h02-last-session");
    await expect(phone(page).locator(".hc-chips .is-on")).toHaveText(["Chân", "Bụng"]);
    await open(page, "h02-already-today");
    await expect(phone(page).locator(".hc-chips .is-on")).toHaveText(["Ngực"]);
    await page.keyboard.press("Escape");
    await expect(row(page, "Lan Anh")).toBeFocused();
    await transition(page, "hc-profile", "h06-admin");
    await expect(phone(page)).toContainText("Huấn luyện viên · Đăng nhập bằng Google");
    await expect(action(page, "hc-admin")).toHaveCount(0);
    await transition(page, "logout", "a01-default");
    await page.goBack();
    await at(page, "a01-default");
  });

  test("large text sheet scrolls to note and submit at compact height", async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize().width, height: 664 });
    const platform = page.viewportSize().width === 360 ? "--android" : "";
    await page.goto("/#h02-confirm--tx2" + platform);
    await group(page, "Cardio").tap();
    await group(page, "Cardio").tap();
    await expect(button(page, "Check-in")).toBeDisabled();
    await group(page, "Tay").tap();
    await note(page).fill("Ghi chú");
    await button(page, "Check-in").tap();
    await expect(phone(page)).toHaveAttribute("data-route", "h03-done--tx2" + platform);
  });
});

test.describe("Web F-T2", () => {
  for (const width of [360, 420, 1280]) {
    test(`phone and sheet fit ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 1280 ? 1040 : 800 });
      await page.goto("/#h01-data");
      await start(page).click();
      const sheet = page.getByRole("dialog");
      await expect(sheet).toBeVisible();
      expect(await sheet.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
      expect(await phone(page).evaluate(element => element.clientWidth)).toBe(width === 1280 ? 390 : width);
      await page.keyboard.press("Escape");
      await expect(start(page)).toBeFocused();
    });
  }
});
