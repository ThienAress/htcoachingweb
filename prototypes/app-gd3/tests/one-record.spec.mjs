import { expect, test } from "@playwright/test";
import { action, at, button, configure, open, phone, transition } from "./mobile.mjs";

test.beforeEach(async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", request => request.fulfill({ contentType: "text/css", body: "" }));
});

test.describe("Web một bữa ăn ở phía khách và HLV", () => {
  test.use({ hasTouch: true });

  const title = "Bữa phụ · 12:30";
  const note = "Chuối và sữa chua trước buổi tập";
  const comment = "Bữa phụ vừa đủ, nhớ uống thêm nước nhé.";
  const meal = page => phone(page).locator(".ht-meal").filter({ hasText: title });
  const posted = page => page.locator(".feed-card").filter({ hasText: "Lan Anh" }).filter({ hasText: title });

  async function coachFeed(page, count) {
    await page.getByRole("link", { name: "Xem phía HLV" }).click();
    await expect(page.locator(".stage > .desktop")).toHaveAttribute("data-route", "w01-data--panel");
    await expect(page.locator(".web-top .web-count")).toHaveText(String(count));
    await expect(page.locator(".web-side .web-count")).toContainText(`${count} bữa chờ nhận xét`);
  }

  async function openForReview(page) {
    await expect(posted(page).locator(".feed-card__note")).toHaveText(note);
    await posted(page).click();
    await expect(page.locator(".stage > .desktop")).toHaveAttribute("data-route", "w02-compose--panel");
    await expect(page.locator(".web-h1")).toHaveText("Lan Anh · Bữa phụ");
    await expect(page.locator(".w2 .kv")).toContainText(note);
  }

  async function checkLists(page, status, meta) {
    await expect(meal(page).locator(".ht-chip")).toHaveText(status);
    await expect(meal(page).locator(".ht-meal__meta")).toHaveText(meta);
    await transition(page, "meals", "a07-data");
    await expect(meal(page).locator(".ht-chip")).toHaveText(status);
    await expect(meal(page).locator(".ht-meal__meta")).toHaveText(meta);
  }

  test("A03, A07, A06, A08, W01 và W02 cùng theo dõi bữa phụ qua hàng đợi và nhận xét", async ({ page }) => {
    await open(page, "a05-meal");
    await phone(page).locator(".ht-seg__opt").filter({ hasText: "Phụ" }).tap();
    await page.locator("#meal-note").tap();
    await at(page, "a05-note");
    await page.locator("#meal-note").fill(note);
    await configure(page, "Mạng", "Mất mạng");
    await transition(page, "send", "a03-offline");
    await expect(meal(page).locator(".ht-chip")).toHaveText("Chờ mạng");
    await transition(page, "meals", "a07-offline");
    await expect(meal(page).locator(".ht-chip")).toHaveText("Chờ mạng");
    await transition(page, "home", "a03-data");
    await transition(page, "queue", "a06-waiting");
    await expect(meal(page).locator(".ht-chip")).toHaveText("Chờ mạng");

    await coachFeed(page, 3);
    await expect(posted(page)).toHaveCount(0);
    await expect(page.locator(".feed-card").filter({ hasText: note })).toHaveCount(0);
    await page.goBack();
    await at(page, "a06-waiting");
    await configure(page, "Mạng", "Có mạng");
    await at(page, "a06-uploading");
    await expect(meal(page).locator(".ht-chip")).toHaveText("Đang gửi");
    await at(page, "a06-empty");
    await expect(phone(page).locator(".ht-toast")).toHaveText("Đã gửi 1 ảnh trong hàng đợi");

    await transition(page, "home", "a03-data");
    await checkLists(page, "Đã gửi", note);
    await meal(page).tap();
    await at(page, "a08-waiting");
    await expect(phone(page).locator("h1")).toHaveText("Bữa phụ");
    await expect(phone(page).locator(".kv")).toContainText(note);
    await expect(phone(page).locator(".wait-card")).toContainText("HLV chưa nhận xét");

    await coachFeed(page, 4);
    await expect(posted(page).locator(".ht-chip")).toHaveText("Chờ nhận xét");
    await openForReview(page);
    await page.getByRole("textbox", { name: "Nội dung nhận xét" }).fill(comment);
    await button(page, "Gửi nhận xét").click();
    await expect(page.locator(".stage > .desktop")).toHaveAttribute("data-route", "w02-sent--panel");
    await expect(page.locator(".cmt-text")).toHaveText(comment);
    await page.getByRole("link", { name: "Xem phía khách" }).click();
    await at(page, "lock-review");
    await transition(page, "notice", "a08-reviewed");
    await expect(phone(page).locator(".kv")).toContainText(note);
    await expect(phone(page).locator(".cmt-text")).toHaveText(comment);
    await transition(page, "detail-back", "a03-data");
    await checkLists(page, "Đã nhận xét", "HLV: " + comment);
    await meal(page).tap();
    await at(page, "a08-reviewed");
    await expect(phone(page).locator(".cmt-text")).toHaveText(comment);

    await coachFeed(page, 3);
    await expect(posted(page).locator(".ht-chip")).toHaveText("Đã nhận xét");
    await expect(page.locator("#web-inbox")).not.toContainText("Lan Anh");
    await openForReview(page);
    await expect(page.locator(".cmt-text")).toHaveText(comment);
    await expect(page.locator(".w2 textarea, .w2 .send-row")).toHaveCount(0);
  });
});

test.describe("iOS một lượt check-in qua hai màn", () => {
  test("H04 và H05 cùng hiển thị bản sửa của Minh Quân trước và sau khi có mạng", async ({ page }) => {
    await open(page, "h04-data");
    const row = action(page, "hc-record").filter({ hasText: "Minh Quân" });
    const detail = phone(page).locator(".hc-list");
    const groups = "Chân, Bụng, Ngực";
    const note = "Chú ý biên độ của hiệp cuối";
    await row.tap();
    await at(page, "h05-hlv");
    await configure(page, "Mạng", "Mất mạng");
    await transition(page, "hc-edit", "h02-confirm");
    await button(page, "Ngực").tap();
    await page.locator("#hc-note").fill(note);
    await transition(page, "hc-submit", "h05-hlv");
    await expect(phone(page).locator(".ht-chip--queued")).toHaveText("Chờ mạng");
    await expect(phone(page)).toContainText("Thay đổi sẽ tự lưu khi có mạng.");
    await expect(detail).toContainText(groups);
    await expect(detail).toContainText(note);
    await transition(page, "hc-history", "h04-data");
    await expect(row.locator(".ht-chip--queued")).toHaveText("Chờ mạng");
    await expect(row).toContainText("09:32 · " + groups + " · còn 2 buổi");

    await configure(page, "Mạng", "Có mạng");
    await at(page, "h04-data");
    await expect(phone(page).locator(".ht-toast")).toHaveText("Đã lưu thay đổi check-in của Minh Quân");
    await expect(row).toHaveCount(1);
    await expect(row).not.toContainText("Chờ mạng");
    await expect(row).toContainText("09:32 · " + groups + " · còn 2 buổi");
    await row.tap();
    await at(page, "h05-hlv");
    await expect(phone(page)).not.toContainText("Chờ mạng");
    await expect(phone(page)).not.toContainText("Thay đổi sẽ tự lưu khi có mạng.");
    await expect(detail).toContainText("Minh Quân");
    await expect(detail).toContainText(groups);
    await expect(detail).toContainText(note);
  });
});
