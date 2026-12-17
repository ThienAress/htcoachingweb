import { test, expect } from "@playwright/test";
import { phone, action, button, at, open, configure, transition } from "./mobile.mjs";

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
    const largeText = page.getByRole("switch", { name: "Chữ 200%" });
    await largeText.tap();
    await expect(card).toHaveCount(0);
    await largeText.tap();
    await expect(card.locator("span span")).toHaveJSProperty("textContent", `“${comment}”`);
    await card.tap();
    await at(page, "a08-reviewed");
    await expect(phone(page).locator(".cmt-text")).toHaveJSProperty("textContent", comment);
  });
});

test.describe("Web T7", () => {
  async function readOnly(page, time, message) {
    await expect(page).toHaveURL(/#w02-compose/);
    await expect(page.locator(".cmt-name")).toHaveText("Bạn");
    await expect(page.locator(".cmt-time")).toHaveText(time);
    await expect(page.locator(".cmt-text")).toHaveText(message);
    await expect(page.locator(".w2 textarea, .w2 .quick, .w2 .send-row, .w2 .ht-banner")).toHaveCount(0);
    await expect(button(page, "Bữa chờ tiếp theo")).toBeEnabled();
  }

  test("D6 reviewed meals from feed, previous and other meals are read-only", async ({ page }) => {
    await page.goto("/#w01-data");
    const snack = page.locator('.feed-card[data-review="lan-snack"]');
    await expect(snack).toBeVisible();
    await expect(page.locator(".feed-card").filter({ hasText: "Bạn:" })).toHaveCount(0);
    await snack.click();
    await readOnly(page, "Hôm qua, 16:10", "Bữa phụ ổn, giữ như vậy trước các buổi tập.");
    await button(page, "Bữa trước").click();
    await readOnly(page, "Hôm qua, 20:30", "Nước dùng khá mặn, lần sau bớt nước nhé. Phần thịt vừa đủ.");
    await button(page, "Bữa chờ tiếp theo").click();
    await expect(page.locator("#w02-t")).toBeEditable();
    await page.locator('.w2 [data-review="lan-breakfast"]').click();
    await readOnly(page, "Hôm nay, 09:20", "Đủ chất xơ, thêm 1 quả trứng nhé.");
  });

  test("D7 previous stops at the first meal", async ({ page }) => {
    await page.goto("/#w02-compose");
    const previous = button(page, "Bữa trước");
    await expect(previous).toBeDisabled();
    await button(page, "Bữa chờ tiếp theo").click();
    await previous.click();
    await expect(previous).toBeDisabled();
  });

  test("D8 only the submitted comment is trimmed across the web and app", async ({ page }) => {
    await page.goto("/#a05-sent");
    const message = "Đủ đạm, thêm rau nhé.";
    await page.locator('[data-action="coach"]').click();
    await page.locator('.feed-card[data-review="app-1"]').click();
    const draft = page.locator("#w02-t");
    await draft.fill("   ");
    await expect(button(page, "Gửi nhận xét")).toBeDisabled();
    await draft.fill("  " + message + "  ");
    await expect(page.locator("[data-counter]")).toHaveText((message.length + 4) + "/500");
    await button(page, "Gửi nhận xét").click();
    await expect(page).toHaveURL(/#w02-sent$/);
    await expect(page.locator(".cmt-text")).toHaveJSProperty("textContent", message);
    await page.locator("[data-customer]").click();
    await action(page, "notice").click();
    await expect(phone(page).locator(".cmt-text")).toHaveJSProperty("textContent", message);
    await button(page, "Quay lại").click();
    await expect(phone(page).locator(".highlight span span")).toHaveJSProperty("textContent", `“${message}”`);
    await page.locator('[data-action="coach"]').click();
    const card = page.locator('.feed-card[data-review="app-1"]');
    await expect(card.locator(".feed-card__note")).toHaveCount(1);
    await expect(card).not.toContainText("Bạn:");
    await card.click();
    await readOnly(page, "Hôm nay, 14:05", message);
  });

  test("D9 only the theme switch applies to web screens", async ({ page }) => {
    for (const route of ["w01-data", "w02-compose", "a03-data", "overview"]) {
      const hash = "#" + route + "--android--tx2";
      await page.goto("/" + hash);
      await expect(page.locator(".switches [role=switch]")).toHaveText(
        route.startsWith("w") ? ["Tối"] : ["Tối", "Android", "Chữ 200%"]
      );
      expect(new URL(page.url()).hash).toBe(hash);
    }
  });
});
