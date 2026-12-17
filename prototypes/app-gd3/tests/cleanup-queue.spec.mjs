import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { phone, action, button, at, open, configure, transition } from "./mobile.mjs";

const network = (page, online) => configure(page, "Mạng", online ? "Có mạng" : "Mất mạng");

test.beforeEach(async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
});

test.describe("Mobile T7 queued edits", () => {
  const message = "Đã lưu thay đổi check-in của Minh Quân";
  const row = page => action(page, "hc-record").filter({ hasText: "Minh Quân" });
  const note = "Tập <b>nhẹ</b> & đều";

  async function editOffline(page, route) {
    await network(page, false);
    await transition(page, "hc-edit", "h02-confirm");
    await button(page, "Ngực").tap();
    await page.locator("#hc-note").fill(note);
    await transition(page, "hc-submit", route);
  }

  for (const detail of [false, true]) {
    test(`D10–D11 deliver exactly once on ${detail ? "detail" : "history"}`, async ({ page }) => {
      await open(page, "h04-data");
      await row(page).tap();
      await at(page, "h05-hlv");
      await editOffline(page, "h05-hlv");
      const chip = phone(page).locator(".ht-chip--queued");
      await expect(chip).toHaveText("Chờ mạng");
      await expect(chip.locator("svg")).toHaveCount(1);
      await expect(phone(page)).toContainText("Thay đổi sẽ tự lưu khi có mạng.");
      await expect(phone(page)).toContainText(note);
      await expect(phone(page)).toContainText("Chân, Bụng, Ngực");
      await transition(page, "hc-history", "h04-data");
      await expect(row(page).locator(".ht-chip--queued")).toHaveText("Chờ mạng");
      await expect(row(page)).toContainText("Chân, Bụng, Ngực · còn 2 buổi");
      await expect(row(page)).not.toContainText(note);
      if (detail) await row(page).tap();
      await network(page, true);
      await expect(phone(page).locator(".ht-toast")).toHaveText(message);
      await expect(chip).toHaveCount(0);
      if (detail) {
        await expect(phone(page)).toContainText(note);
        await transition(page, "hc-history", "h04-data");
      }
      await network(page, false);
      await network(page, true);
      await expect(phone(page).locator(".ht-toast")).toHaveCount(0);
      await expect(row(page)).toHaveCount(1);
      await expect(row(page)).toContainText("Chân, Bụng, Ngực · còn 2 buổi");
    });
  }

  test("D10–D11 H03 edit returns to offline list and announces both deliveries", async ({ page }) => {
    await open(page, "h03-done");
    await editOffline(page, "h01-offline");
    await button(page, "Check-in cho Thu Hà").tap();
    await button(page, "Lưng").tap();
    await transition(page, "hc-submit", "h01-offline");
    await network(page, true);
    await at(page, "h03-done");
    await expect(phone(page).locator(".hc-done")).toContainText(message + ". Đã check-in cho Thu Hà · còn 9 buổi");
    await transition(page, "hc-history", "h04-data");
    await expect(row(page)).toHaveCount(1);
    await expect(row(page)).toContainText("Chân, Bụng, Ngực · còn 2 buổi");
  });
});

test.describe("Mobile T7 customers and overview", () => {
  async function ownMeal(page) {
    await expect(phone(page).locator(".ht-meal__title")).toHaveText(["Bữa trưa · 12:30"]);
    await expect(phone(page).locator(".highlight")).toHaveCount(0);
    await expect(phone(page)).not.toContainText("Đủ chất xơ, thêm 1 quả trứng nhé.");
  }

  for (const queued of [false, true]) {
    test(`D12 confirmed customer sees only their first ${queued ? "queued" : "direct"} meal`, async ({ page }) => {
      await open(page, "a03-confirmed");
      await transition(page, "capture", "a04-camera");
      await transition(page, "shutter", "a05-meal");
      if (queued) {
        await network(page, false);
        await transition(page, "send", "a03-offline");
        await ownMeal(page);
        await network(page, true);
        await at(page, "a06-empty");
      } else {
        await transition(page, "send", "a05-sending");
        await at(page, "a05-sent");
        await ownMeal(page);
      }
      await transition(page, "home", "a03-data");
      await ownMeal(page);
      await transition(page, "meals", "a07-data");
      await ownMeal(page);
      await expect(phone(page)).toContainText("Tuần này: 1 bữa đã gửi");
      await transition(page, "notifications", "a10-data");
      await expect(action(page, "notice")).toHaveCount(1);
      await expect(action(page, "notice")).toHaveAttribute("data-meal", "plan");
    });
  }

  test("D13 reload keeps Admin, a new tab uses the route default", async ({ page, context }) => {
    await open(page, "h01-data");
    await configure(page, "Loại tài khoản", "Admin");
    await page.reload();
    await at(page, "h01-data");
    await expect(phone(page)).toHaveAttribute("data-account", "admin");
    const other = await context.newPage();
    await other.route("https://fonts.googleapis.com/**", route => route.abort());
    await other.goto(page.url());
    await expect(phone(other)).toHaveAttribute("data-account", "hlv");
    await other.close();
  });

  test("D13 profile retains the selected package through reload", async ({ page }) => {
    await open(page);
    await configure(page, "Loại tài khoản", "Chưa có gói");
    await configure(page, "Gói của khách chưa có gói", "Đang phân công HLV");
    await at(page, "a03-assigning");
    await transition(page, "profile", "a11-default");
    await page.reload();
    await at(page, "a11-default");
    await expect(phone(page)).toHaveAttribute("data-account", "nopkg");
    await expect(phone(page).locator(".profile")).toContainText("Đang phân công huấn luyện viên");
    await transition(page, "home", "a03-assigning");
  });

  test("D14 reconnect from attendance delivers the meal before returning home", async ({ page }) => {
    await open(page, "a03-offline");
    await transition(page, "sessions", "a09-offline");
    await network(page, true);
    await at(page, "a06-uploading");
    await at(page, "a06-empty");
    await expect(phone(page).locator(".ht-toast")).toHaveText("Đã gửi 1 ảnh trong hàng đợi");
    await transition(page, "home", "a03-data");
    await expect(action(page, "queue")).toHaveCount(0);
    await expect(phone(page).locator(".ht-chip--sent")).toHaveCount(1);
  });

  test("D15 overview keeps primary buttons and its own start control orange", async ({ page }) => {
    await open(page, "a05-meal");
    const color = await action(page, "send").evaluate(element => getComputedStyle(element).backgroundColor);
    expect(color).toBe("rgb(201, 67, 0)");
    await page.goto("/#overview");
    await expect(page.locator('[data-screen="a05"] [data-action="send"]')).toHaveCSS("background-color", color);
    await expect(page.locator(".flow-head button").first()).toHaveCSS("background-color", color);
  });

  test("D16 review alerts keep toggling within their own switch case", async ({ page }) => {
    await open(page, "a11-default");
    const source = await readFile(new URL("../src/account.js", import.meta.url), "utf8");
    expect(source).not.toMatch(/case\s+"[^"]+":\s*(?:const|let)\s/);
    const toggle = action(page, "reviewAlerts");
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.tap();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.tap();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
  });
});
