import { test, expect } from "@playwright/test";
import { phone, action, button, at, open, configure, transition } from "./mobile.mjs";

const network = (page, online) => configure(page, "Mạng", online ? "Có mạng" : "Mất mạng");
const version = (page, value) => configure(page, "Phiên bản app", value);

test.beforeEach(async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
});

async function sendReview(page, comment) {
  await page.locator('[data-action="coach"]').click();
  await page.locator('.feed-card[data-review="app-1"]').click();
  await page.locator("#w02-t").fill(comment);
  await button(page, "Gửi nhận xét").click();
  await expect(page.locator(".stage .desktop")).toHaveAttribute("data-route", /^w02-sent/);
}

test.describe("Mobile T7", () => {
  test("D3 lock notifications stay unread until opened in the inbox", async ({ page }) => {
    await open(page, "lock-review");
    await transition(page, "notice", "a08-reviewed");
    await transition(page, "detail-back", "a03-data");
    const dot = action(page, "notifications").locator(".ht-tab__dot");
    await expect(dot).toHaveCount(1);
    await transition(page, "notifications", "a10-data");
    const lunch = phone(page).locator('.ht-notif[data-meal="reviewedLunch"]');
    await expect(lunch).toHaveClass(/is-unread/);
    await lunch.tap();
    await at(page, "a08-reviewed");
    await transition(page, "detail-back", "a10-data");
    await expect(lunch).not.toHaveClass(/is-unread/);
    await expect(dot).toHaveCount(1);
    await action(page, "read-all").tap();
    await expect(dot).toHaveCount(0);
  });

  test("D4 a new lock notification takes priority over the blocked home page", async ({ page }) => {
    await open(page, "lock-review");
    await transition(page, "notice", "a08-reviewed");
    await transition(page, "detail-back", "a03-data");
    await version(page, "Bắt buộc cập nhật");
    await at(page, "a15-required");
    await page.goBack();
    await at(page, "lock-review");
    await transition(page, "notice", "a15-required");
    await version(page, "Mới");
    await at(page, "a08-reviewed");
    await expect(phone(page).locator(".cmt-text")).toContainText("Đĩa cân đối");
  });

  test("D5 latest review replaces the breakfast highlight and opens its own meal", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1040 });
    await open(page, "a05-sent");
    const comment = "Thêm <b>rau</b> & đạm nhé.";
    await sendReview(page, comment);
    await page.locator("[data-customer]").tap();
    await transition(page, "notice", "a08-reviewed");
    await transition(page, "detail-back", "a03-data");
    const card = phone(page).locator(".highlight");
    await expect(card.locator("b")).toHaveText("HLV Khoa đã nhận xét bữa trưa");
    await expect(card.locator("span span")).toHaveJSProperty("textContent", `“${comment}”`);
    await card.tap();
    await at(page, "a08-reviewed");
    await expect(phone(page).locator(".cmt-text")).toHaveJSProperty("textContent", comment);
  });
});
