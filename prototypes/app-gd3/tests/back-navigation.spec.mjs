import { test, expect } from "@playwright/test";
import { phone, action, button, at, open, configure, transition } from "./mobile.mjs";

async function arrow(page, destination, previous) {
  await button(page, "Quay lại").tap();
  await at(page, destination);
  await page.goBack();
  await at(page, previous);
}

async function historyDetail(page) {
  await open(page, "h01-data");
  await transition(page, "hc-history", "h04-data");
  await phone(page).locator(".hc-row").filter({ hasText: "07:05" }).tap();
  await at(page, "h05-hlv");
}

test.describe("Mobile D1–D2 back navigation", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
  });

  for (const [tab, destination, selector] of [
    ["home", "a03-data", ".highlight"],
    ["meals", "a07-data", ".ht-meal"],
    ["notifications", "a10-data", ".ht-notif"],
  ]) {
    test("D1 A08 from " + tab, async ({ page }) => {
      await open(page, "a11-default");
      await transition(page, tab, destination);
      await phone(page).locator(selector).first().tap();
      if (tab === "meals") await at(page, "a08-photo-loading");
      await at(page, tab === "meals" ? "a08-waiting" : "a08-reviewed");
      await arrow(page, destination, "a11-default");
    });
  }

  test("D1 a different network state replaces the meal list entry", async ({ page }) => {
    await open(page);
    await transition(page, "meals", "a07-data");
    await phone(page).locator(".ht-meal").first().tap();
    await at(page, "a08-waiting");
    await configure(page, "Mạng", "Mất mạng");
    await arrow(page, "a07-offline", "a03-data");
  });

  test("D1 A08 from the lock screen replaces detail with Today", async ({ page }) => {
    await open(page, "lock-review");
    await transition(page, "notice", "a08-reviewed");
    await arrow(page, "a03-data", "lock-review");
  });

  for (const [tab, route, start] of [
    ["home", "a03-data", "a11-default"], ["profile", "a11-default", "a03-data"],
  ]) {
    test("D1 A09 after loading and reload from " + tab, async ({ page }) => {
      await open(page, start);
      await transition(page, tab, route);
      await transition(page, "sessions", "a09-loading");
      await at(page, "a09-data");
      await page.reload();
      await at(page, "a09-data");
      await arrow(page, route, start);
    });
  }

  test("D1 flags selected on A09 are carried to the earlier entry", async ({ page }) => {
    await open(page);
    await transition(page, "profile", "a11-default");
    await action(page, "sessions").tap();
    await at(page, "a09-data");
    await page.getByRole("button", { name: "Bảng điều khiển" }).tap();
    const dialog = page.locator("dialog.panel");
    await dialog.getByRole("radio", { name: "Tối", exact: true }).check();
    await dialog.getByRole("button", { name: "Đóng" }).tap();
    await page.reload();
    await expect(phone(page)).toHaveAttribute("data-route", /^a09-data--(android--)?panel--dark$/);
    await button(page, "Quay lại").tap();
    await expect(phone(page)).toHaveAttribute("data-route", /^a11-default--(android--)?panel--dark$/);
    await page.goBack();
    await at(page, "a03-data");
  });

  for (const [key, route] of [
    ["devices", "a12-list"], ["privacy", "a13-default"], ["consequences", "a14-consequences"],
  ]) {
    test("D1 back through " + route, async ({ page }) => {
      await open(page);
      await transition(page, "profile", "a11-default");
      await transition(page, key, route);
      if (key === "devices") {
        await action(page, "revoke").first().tap();
        await at(page, "a12-revoked");
      }
      if (key === "consequences") {
        await transition(page, "reauth", "a14-reauth");
        await page.keyboard.press("Escape");
        await at(page, "a14-consequences");
      }
      await arrow(page, "a11-default", "a03-data");
    });
  }

  test("D1 tabs push a new entry and journal settings return to journal profile", async ({ page }) => {
    await open(page, "a03-fitness");
    await transition(page, "profile", "a11-fitness");
    await transition(page, "home", "a03-fitness");
    await transition(page, "profile", "a11-fitness");
    await page.goBack();
    await at(page, "a03-fitness");
    await transition(page, "profile", "a11-fitness");
    await transition(page, "privacy", "a13-default");
    await arrow(page, "a11-fitness", "a03-fitness");
  });

  test("D1 A06 queue opened from the banner", async ({ page }) => {
    await open(page, "a03-offline");
    await transition(page, "profile", "a11-default");
    await transition(page, "home", "a03-data");
    await transition(page, "queue", "a06-waiting");
    await arrow(page, "a03-data", "a11-default");
  });

  test("D1 Apple not linked returns to the nearest welcome entry", async ({ page }) => {
    await open(page);
    await button(page, "Bảng điều khiển").tap();
    await page.locator('dialog [data-start="a01-default"]').tap();
    await at(page, "a01-default");
    await configure(page, "Kết quả đăng nhập", "Apple chưa liên kết");
    await transition(page, "apple", "a01-signing-in");
    await at(page, "a01-apple-unlinked");
    await arrow(page, "a01-default", "a03-data");
  });

  for (const [route, target] of [["a09-data", "a03-data"], ["h05-hlv", "h04-data"]]) {
    test("D1 direct entry replaces " + route, async ({ page }) => {
      await open(page, "a11-default");
      await open(page, route);
      await arrow(page, target, "a11-default");
    });
  }

  test("D1 H05 returns through history to the list", async ({ page }) => {
    await historyDetail(page);
    await arrow(page, "h04-data", "h01-data");
  });

  for (const close of ["Hủy", "Escape", "backdrop"]) {
    test("D2 closing the edit sheet with " + close, async ({ page }) => {
      await historyDetail(page);
      await transition(page, "hc-edit", "h02-confirm");
      await expect(phone(page).locator(".hc-time a")).toBeFocused();
      if (close === "Escape") await page.keyboard.press("Escape");
      else if (close === "backdrop") await phone(page).locator(".ht-scrim").tap({ position: { x: 10, y: 10 } });
      else await button(page, close).tap();
      await at(page, "h05-hlv");
      await expect(action(page, "hc-edit")).toBeFocused();
      await page.goBack();
      await at(page, "h04-data");
    });
  }

  test("D2 Forward cannot submit the same edit twice", async ({ page }) => {
    await historyDetail(page);
    await transition(page, "hc-edit", "h02-confirm");
    await button(page, "Vai").tap();
    await transition(page, "hc-submit", "h05-hlv");
    await expect(phone(page)).toContainText("Ngực, Tay, Vai");
    await page.goForward();
    await at(page, "h05-hlv");
    await expect(phone(page).getByRole("dialog")).toHaveCount(0);
    await arrow(page, "h04-data", "h01-data");
  });

  test("D2 canceling from H01 goes back to its list entry", async ({ page }) => {
    await open(page, "h04-data");
    await transition(page, "hc-list", "h01-data");
    await button(page, "Check-in cho Thu Hà").tap();
    await at(page, "h02-confirm");
    await button(page, "Hủy").tap();
    await at(page, "h01-data");
    await page.goBack();
    await at(page, "h04-data");
  });
});
