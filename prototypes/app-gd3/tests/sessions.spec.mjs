import { test, expect } from "@playwright/test";
import { phone, action, button, at, open, configure, transition } from "./mobile.mjs";

const attendance = page => phone(page).locator("[data-attendance]");
const viewHistory = page => attendance(page).getByRole("link", { name: "Xem lịch sử điểm danh" });
const profileLink = page => phone(page).getByRole("link", { name: /^Buổi tập/ });
const network = (page, online) => configure(page, "Mạng", online ? "Có mạng" : "Mất mạng");
const rows = page => phone(page).getByRole("listitem");

async function backTo(page, target) {
  await button(page, "Quay lại").tap();
  await at(page, target);
}

async function expectHistory(page) {
  await expect(phone(page).getByRole("navigation")).toHaveCount(0);
  await expect(phone(page).getByRole("img", { name: "Còn 7 trên 24 buổi" })).toBeVisible();
  await expect(rows(page)).toHaveCount(17);
  await expect(rows(page).first()).toContainText("Ngực, Tay");
  await expect(rows(page).first()).toContainText("15/12/2026 · 07:05");
  await expect(rows(page).first()).toContainText("Còn 7 buổi");
  await expect(rows(page).nth(1)).toContainText("Ghi chú: Tăng tạ Lat Pulldown");
  await expect(rows(page).last()).toContainText("08/11/2026 · 07:00");
  await expect(rows(page).last()).toContainText("Còn 23 buổi");
}

test.describe("Mobile F-C3", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
  });

  test("one tap from Today, then immediate access from Profile", async ({ page }) => {
    await open(page);
    await expect(attendance(page)).toContainText("Ngực, Tay");
    await expect(attendance(page)).toContainText("07:05");
    await expect(attendance(page)).toContainText("Còn 7 buổi");
    await page.evaluate(() => {
      window.taps = 0;
      document.addEventListener("touchstart", () => window.taps++);
    });
    await viewHistory(page).tap();
    await at(page, "a09-loading");
    await expect(phone(page).locator('[aria-busy="true"]')).toContainText("Đang tải buổi tập");
    await at(page, "a09-data");
    expect(await page.evaluate(() => window.taps)).toBe(1);
    await expectHistory(page);
    await rows(page).last().scrollIntoViewIfNeeded();
    await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
    await backTo(page, "a03-data");
    await transition(page, "profile", "a11-default");
    await expect(phone(page).locator(".ht-list .ht-row").first()).toContainText("Số buổi còn lại và lịch sử tập");
    await page.evaluate(() => {
      document.addEventListener("click", () => { window.entry = location.hash; }, { once: true });
    });
    await profileLink(page).tap();
    await at(page, "a09-data");
    expect(await page.evaluate(() => window.entry)).toMatch(/^#a09-data--/);
    await backTo(page, "a11-default");
  });

  for (const entry of ["a03-data", "a11-default"]) {
    test("Back skips loading and network transitions from " + entry, async ({ page }) => {
      await open(page, entry);
      await action(page, "sessions").tap();
      await at(page, "a09-loading");
      await at(page, "a09-data");
      await network(page, false);
      await at(page, "a09-offline");
      await expect(phone(page).locator(".ht-netbar")).toHaveText("Đang mất mạng");
      await expect(phone(page)).toContainText("Cập nhật lúc 07:42");
      await expectHistory(page);
      await network(page, true);
      await at(page, "a09-data");
      await page.goBack();
      await at(page, entry);
      await transition(page, "sessions", "a09-data");
      await network(page, false);
      await backTo(page, entry);
    });
  }

  test("retry replaces the error and loading entries", async ({ page }) => {
    await open(page, "a09-error");
    const length = await page.evaluate(() => history.length);
    await button(page, "Thử lại").tap();
    await at(page, "a09-loading");
    await at(page, "a09-data");
    expect(await page.evaluate(() => history.length)).toBe(length);
    await backTo(page, "a03-data");
  });

  test("direct routes return to the account's home", async ({ page }) => {
    for (const key of ["loading", "data", "empty", "offline", "error"]) {
      await open(page, "a09-" + key);
      await backTo(page, "a03-data");
    }
    await open(page, "a09-ended");
    await expect(phone(page)).toHaveAttribute("data-account", "nopkg");
    await expect(rows(page)).toHaveCount(12);
    await expect(rows(page).last()).toContainText("03/11/2026 · 18:10");
    await expect(rows(page).last()).toContainText("Còn 11 buổi");
    await backTo(page, "a03-inactive");
    await transition(page, "profile", "a11-default");
    await transition(page, "sessions", "a09-ended");
  });

  for (const [home, description, target] of [
    ["a03-no-package", "Chưa có gói huấn luyện"],
    ["a03-pending", "Gói huấn luyện đang chờ xác nhận"],
    ["a03-assigning", "Đang phân công huấn luyện viên", "a09-empty"],
    ["a03-inactive", "Gói huấn luyện không hoạt động", "a09-ended"],
    ["a03-confirmed", "Khách của HLV Khoa", "a09-empty"],
  ]) {
    test("package status controls profile and history for " + home, async ({ page }) => {
      await open(page, home);
      await expect(attendance(page)).toHaveCount(0);
      await transition(page, "profile", "a11-default");
      await expect(phone(page).locator(".profile p")).toHaveText(description + " · Đăng nhập bằng Google");
      await expect(phone(page).locator(".ht-tab")).toHaveCount(home === "a03-confirmed" ? 5 : 4);
      await expect(action(page, "profile")).toHaveAttribute("aria-current", "page");
      await transition(page, "devices", "a12-list");
      await backTo(page, "a11-default");
      if (!target) {
        await expect(profileLink(page)).toHaveCount(0);
        return;
      }
      await profileLink(page).tap();
      await at(page, "a09-loading");
      await at(page, target);
      await expect(rows(page)).toHaveCount(target === "a09-empty" ? 0 : 12);
      await network(page, false);
      await at(page, target);
      await expect(phone(page).locator(".ht-netbar")).toHaveText("Đang mất mạng");
      await network(page, true);
      await at(page, target);
      await backTo(page, "a11-default");
    });
  }

  test("privacy and deletion return to Profile before activation", async ({ page }) => {
    await open(page, "a03-pending");
    await transition(page, "profile", "a11-default");
    await transition(page, "privacy", "a13-default");
    await backTo(page, "a11-default");
    await transition(page, "consequences", "a14-consequences");
    await backTo(page, "a11-default");
    await expect(profileLink(page)).toHaveCount(0);
  });

  test("no attendance on loading, error or personal journal screens", async ({ page }) => {
    for (const route of ["a03-loading", "a03-error", "a03-fitness"]) {
      await open(page, route);
      await expect(attendance(page)).toHaveCount(0);
    }
    await transition(page, "profile", "a11-fitness");
    await expect(profileLink(page)).toHaveCount(0);
  });

  test("attendance after sending, on reconnect and in the offline queue", async ({ page }) => {
    await open(page, "a05-meal");
    await transition(page, "send", "a05-sending");
    await at(page, "a05-sent");
    await expect(viewHistory(page)).toBeVisible();
    await open(page, "a17-online");
    await expect(viewHistory(page)).toBeVisible();
    await open(page, "a05-meal");
    await network(page, false);
    await transition(page, "send", "a03-offline");
    await expect(attendance(page)).toContainText("Còn 7 buổi");
    await viewHistory(page).tap();
    await at(page, "a09-offline");
    await expectHistory(page);
    await network(page, true);
    await at(page, "a06-uploading");
    await at(page, "a06-empty");
    await expect(phone(page).locator(".ht-toast")).toHaveText("Đã gửi 1 ảnh trong hàng đợi");
    await transition(page, "home", "a03-data");
    await expect(action(page, "queue")).toHaveCount(0);
  });

  test("attendance scrolls above the camera at 200% text", async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize().width, height: 664 });
    await open(page, "a03-data--tx2");
    await phone(page).locator(".scr").evaluate(node => { node.scrollTop = node.scrollHeight; });
    const row = attendance(page).locator(".ht-row");
    await expect(row).toBeInViewport({ ratio: 1 });
    const rect = await row.boundingBox();
    const camera = await phone(page).locator(".ht-capture").boundingBox();
    expect(rect.y + rect.height).toBeLessThanOrEqual(camera.y);
  });

  test("session list fits narrow screens and desktop frames", async ({ page }) => {
    for (const width of [360, 420, 1280]) {
      await page.setViewportSize({ width, height: width === 1280 ? 1040 : 800 });
      await open(page, "a09-data--tx2");
      const frame = phone(page);
      await expect(frame).toHaveCSS("width", width === 1280 ? "390px" : width + "px");
      const overflow = await frame.evaluate(root => {
        const elements = root.querySelectorAll(".scr, .ht-list, .ht-row, .ht-row__text, .ht-row__sub");
        return Array.from(elements).some(node => node.scrollWidth > node.clientWidth + 1);
      });
      expect(overflow).toBe(false);
      await frame.getByRole("region", { name: "Buổi tập" }).press("End");
      await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
    }
  });

  test("coach and customer see the same receipts, with only December in H04", async ({ page }) => {
    await open(page, "h01-data");
    await expect(phone(page).locator(".hc-row").filter({ hasText: "Lan Anh" })).toContainText("còn 7 buổi");
    await open(page, "h04-data");
    await expect(phone(page).locator(".sec-title")).toHaveText([
      "Hôm nay · 15/12", "Thứ Bảy · 13/12", "Thứ Năm · 11/12", "Thứ Ba · 09/12",
      "Thứ Bảy · 06/12", "Thứ Năm · 04/12", "Thứ Ba · 02/12",
    ]);
    await expect(phone(page).locator(".sec-head .scr-small")).toHaveText([
      "2 buổi", "3 buổi", "1 buổi", "1 buổi", "1 buổi", "1 buổi", "1 buổi",
    ]);
    const lan = phone(page).locator(".hc-row").filter({ hasText: "Lan Anh" });
    await expect(lan).toHaveCount(7);
    await expect(lan.first()).toContainText("07:05 · Ngực, Tay · còn 7 buổi");
    await lan.filter({ hasText: "06:58" }).tap();
    await at(page, "h05-hlv");
    await expect(phone(page)).toContainText("Thứ Năm, 11/12 · 06:58");
    await transition(page, "hc-edit", "h02-confirm");
    await expect(phone(page).getByRole("dialog")).toContainText("Thứ Năm, 11/12, 06:58");
    await open(page, "a09-data");
    await expectHistory(page);
  });
});
