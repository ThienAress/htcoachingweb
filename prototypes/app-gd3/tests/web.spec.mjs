import { expect, test } from "@playwright/test";

const frame = page => page.locator(".stage > [data-route]");
const button = (page, name) => page.getByRole("button", { name, exact: true });
const link = (page, name) => page.getByRole("link", { name, exact: true });
const input = page => page.getByRole("textbox", { name: "Nội dung nhận xét" });
const at = (page, route) => expect(frame(page)).toHaveAttribute("data-route", route);

async function configure(page, field, option) {
  await button(page, "Bảng điều khiển").click();
  const group = page.getByRole("dialog").getByRole("group", { name: field, exact: true });
  await group.getByRole("radio", { name: option, exact: true }).check();
  await button(page, "Đóng").click();
}

async function counts(page, n) {
  await expect(page.locator(".web-top .web-count")).toHaveText(String(n));
  await expect(page.locator(".web-side .web-count")).toContainText(`${n} bữa chờ nhận xét`);
}

async function submit(page, action = "Gửi nhận xét", destination = "w02-sent") {
  await button(page, action).click();
  await at(page, "w02-sending");
  await expect(input(page)).toBeDisabled();
  await expect(button(page, "Đang gửi…")).toBeDisabled();
  await expect(page.locator(".quick button:disabled")).toHaveCount(3);
  await at(page, destination);
}

test.describe("Web F-T1", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
  });

  test("start from Overview and open the selected pending meal from the bell", async ({ page }) => {
    await page.goto("/#overview");
    await page.locator('.flow [data-start="w01-data"]').click();
    await at(page, "w01-data");
    await counts(page, 3);
    const bell = button(page, "Thông báo, có thông báo mới");
    const list = page.getByRole("region", { name: "Bữa ăn chờ nhận xét" });
    await bell.click();
    await expect(list.locator("img")).toHaveCount(3);
    await expect(list.locator(".ht-meal__title")).toHaveText([
      "Lan Phạm gửi bữa trưa", "Đức Huy gửi bữa trưa", "Quốc Bảo gửi bữa sáng",
    ]);
    await expect(list.locator(".ht-meal__meta")).toHaveText(["12:30", "12:10", "07:40"]);
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    await expect(bell).toBeFocused();
    await bell.click();
    await page.locator(".web-h1").click();
    await expect(list).toBeHidden();
    await expect(bell).toBeFocused();
    await bell.click();
    await link(page, "Xem tất cả bữa ăn").click();
    await at(page, "w01-data");
    await expect(list).toBeHidden();
    await bell.click();
    await list.getByRole("link", { name: /Đức Huy/ }).click();
    await at(page, "w02-compose");
    await expect(page.locator(".web-h1")).toHaveText("Đức Huy · Bữa trưa");
    await expect(page.locator(".w2-photo img")).toHaveAttribute("src", /bun-bo.svg$/);
    await button(page, "Thêm rau").click();
    await submit(page);
    await expect(page.locator(".cmt-text")).toHaveText("Thêm rau");
    await expect(link(page, "Xem phía khách")).toHaveCount(0);
    await counts(page, 2);
    await link(page, "Bữa chờ tiếp theo: Quốc Bảo, sáng 07:40").click();
    await at(page, "w02-compose");
    await expect(page.locator(".web-h1")).toHaveText("Quốc Bảo · Bữa sáng");
  });

  test("feed, suggestions, previous meal, send and Back skip the sending step", async ({ page }) => {
    await page.goto("/#w01-data");
    const cards = page.locator(".feed-card");
    await expect(cards).toHaveCount(8);
    await expect(page.locator(".feed-card.is-new .ht-sr")).toHaveText(["Mới.", "Mới.", "Mới."]);
    await cards.first().click();
    await at(page, "w02-compose");
    const draft = input(page);
    await draft.fill("Tốt.");
    for (const label of ["Đủ đạm", "Thêm rau", "Bớt tinh bột"]) await button(page, label).click();
    const message = "Tốt. Đủ đạm Thêm rau Bớt tinh bột";
    await expect(draft).toHaveValue(message);
    await expect(page.locator("[data-counter]")).toHaveText(message.length + "/500");
    await button(page, "Bữa chờ tiếp theo").click();
    await expect(page.locator(".web-h1")).toContainText("Đức Huy");
    await draft.fill("a".repeat(500));
    await expect(button(page, "Đủ đạm")).toBeDisabled();
    await expect(page.locator("[data-counter]")).toHaveText("500/500");
    await button(page, "Bữa trước").click();
    await expect(draft).toHaveValue(message);
    await submit(page);
    await counts(page, 2);
    await expect(page.locator(".cmt-time")).toHaveText("Hôm nay, 14:05");
    await expect(page.locator(".cmt-text")).toHaveText(message);
    await page.goBack();
    await at(page, "w02-compose");
    await link(page, "Bữa ăn của khách").click();
    await at(page, "w01-data");
    await expect(cards.first().locator(".ht-chip")).toHaveText("Đã nhận xét");
    await counts(page, 2);
  });

  test("keyboard selection, saved filters, no results and clear", async ({ page }) => {
    await page.goto("/#w01-data");
    const client = page.locator('[data-filter="client"] button');
    const status = page.locator('[data-filter="status"] button');
    await client.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await at(page, "w01-filter");
    const cards = page.locator(".feed-card");
    await expect(cards.locator(".feed-card__who")).toHaveText(["Mới. Lan Phạm", "Lan Phạm", "Lan Phạm"]);
    await cards.last().click();
    await expect(page.locator(".web-h1")).toHaveText("Lan Phạm · Bữa phụ");
    await link(page, "Bữa ăn của khách").click();
    await expect(client).toHaveText("Lan Phạm");
    await expect(cards).toHaveCount(3);
    await client.click();
    await page.getByRole("option", { name: "Thảo Vy" }).click();
    await status.click();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Escape");
    await expect(status).toBeFocused();
    await status.click();
    await page.getByRole("option", { name: "Chờ nhận xét" }).click();
    await at(page, "w01-no-results");
    await expect(cards).toHaveCount(0);
    await expect(frame(page)).toContainText("Thảo Vy chưa gửi bữa mới trong 7 ngày gần nhất.");
    await counts(page, 3);
    await button(page, "Xóa bộ lọc").click();
    await at(page, "w01-data");
    await expect(client).toHaveText("Tất cả khách (4)");
    await expect(status).toHaveText("Tất cả");
    await expect(cards).toHaveCount(8);
  });

  test("failed review preserves input and retry uses the updated control", async ({ page }) => {
    await page.goto("/#w02-compose");
    await configure(page, "Gửi nhận xét", "Lỗi");
    const message = "Thêm rau & <b>giữ nguyên chữ</b>.";
    await input(page).fill(message);
    await submit(page, "Gửi nhận xét", "w02-error");
    await expect(input(page)).toHaveValue(message);
    await counts(page, 3);
    await configure(page, "Gửi nhận xét", "Thành công");
    await submit(page, "Gửi lại");
    await expect(page.locator(".cmt-text")).toHaveText(message);
    await counts(page, 2);
    await configure(page, "Gửi nhận xét", "Lỗi");
    await button(page, "Bảng điều khiển").click();
    await button(page, "Đặt lại dữ liệu").click();
    await at(page, "a03-data");
    await link(page, "Xem phía HLV").click();
    await counts(page, 3);
    await button(page, "Bảng điều khiển").click();
    const control = page.getByRole("group", { name: "Gửi nhận xét", exact: true });
    await expect(control.getByRole("radio", { name: "Thành công" })).toBeChecked();
  });

  test("F-C1 to coach, lock screen, A08 and the new unread notice in A10", async ({ page }) => {
    await page.goto("/#a03-data");
    await link(page, "Chụp bữa ăn").click();
    await at(page, "a04-camera");
    await button(page, "Chụp ảnh").click();
    await at(page, "a05-meal");
    await page.locator("#meal-note").click();
    await at(page, "a05-note");
    const note = "Lan Anh <i>ăn trưa</i> & uống nước";
    await page.locator("#meal-note").fill(note);
    await button(page, "Gửi cho HLV").click();
    await at(page, "a05-sending");
    await at(page, "a05-sent");
    const lunch = frame(page).locator("a.ht-meal").filter({ hasText: "Bữa trưa · 12:30" });
    await expect(lunch.locator(".ht-chip")).toHaveText("Đã gửi");
    await expect(lunch.locator(".ht-meal__meta")).toHaveJSProperty("textContent", note);
    await link(page, "Xem phía HLV").click();
    await at(page, "w01-data");
    await counts(page, 4);
    const first = page.locator(".feed-card").first();
    await expect(first).toContainText("Lan Anh");
    await expect(first).toContainText("Chờ nhận xét");
    await expect(first.locator(".feed-card__note")).toHaveText(note);
    await first.click();
    await at(page, "w02-compose");
    await expect(page.locator(".web-h1")).toHaveText("Lan Anh · Bữa trưa");
    await expect(page.locator(".kv")).toContainText(note);
    const comment = "Tốt lắm <b>Lan Anh</b> & giữ đều nhé.\nThêm rau.";
    await input(page).fill(comment);
    await submit(page);
    await expect(page.locator(".cmt-text")).toHaveJSProperty("textContent", comment);
    await counts(page, 3);
    await link(page, "Xem phía khách").click();
    await at(page, "lock-review");
    await expect(frame(page)).not.toContainText("Lan Anh");
    await frame(page).getByRole("button", { name: /HLV đã nhận xét bữa ăn/ }).click();
    await at(page, "a08-reviewed");
    await expect(page.locator(".cmt-text")).toHaveJSProperty("textContent", comment);
    await expect(page.locator(".kv")).toContainText(note);
    await button(page, "Quay lại").click();
    await at(page, "a03-data");

    async function checkReviewedLunch(returnRoute) {
      await expect(lunch.locator(".ht-chip")).toHaveText("Đã nhận xét");
      await expect(lunch.locator(".ht-meal__meta")).toHaveJSProperty("textContent", "HLV: " + comment);
      await lunch.click();
      await at(page, "a08-reviewed");
      await expect(page.locator(".cmt-text")).toHaveJSProperty("textContent", comment);
      await button(page, "Quay lại").click();
      await at(page, returnRoute);
    }
    await checkReviewedLunch("a03-data");
    await link(page, "Bữa ăn").click();
    await at(page, "a07-data");
    await checkReviewedLunch("a07-data");

    await frame(page).getByRole("link", { name: /Thông báo/ }).click();
    await at(page, "a10-data");
    const notice = page.locator(".ht-notif").first();
    await expect(notice).toHaveClass(/is-unread/);
    await expect(notice.locator(".ht-notif__text")).toHaveJSProperty("textContent", comment);
    await notice.click();
    await at(page, "a08-reviewed");
    await expect(page.locator(".cmt-text")).toHaveJSProperty("textContent", comment);
    await button(page, "Quay lại").click();
    await at(page, "a10-data");
    await expect(notice).not.toHaveClass(/is-unread/);
  });

  test("only delivered photos appear, and a state selection resets the feed", async ({ page }) => {
    await page.goto("/#a03-offline");
    await link(page, "Xem phía HLV").click();
    await at(page, "w01-data");
    await counts(page, 3);
    await expect(page.locator(".ht-netbar")).toHaveCount(0);
    await expect(frame(page)).not.toContainText("Lan Anh");
    await page.goBack();
    await at(page, "a03-offline");
    await configure(page, "Mạng", "Có mạng");
    await at(page, "a06-empty");
    await link(page, "Xem phía HLV").click();
    await counts(page, 4);
    await page.locator(".picker button").click();
    await page.locator('[data-open="w01-data"]').click();
    await counts(page, 3);
    await expect(frame(page)).not.toContainText("Lan Anh");
  });

  test("Mở bản web works for a staff account even after sign out", async ({ page }) => {
    await page.goto("/#a01-staff-account");
    await link(page, "Mở bản web").click();
    await at(page, "w01-data");
    await page.goBack();
    await button(page, "Đăng xuất").click();
    await at(page, "a01-default");
    await configure(page, "Kết quả đăng nhập", "Tài khoản HLV");
    await button(page, "Tiếp tục với Google").click();
    await at(page, "a01-staff-account");
    await link(page, "Mở bản web").click();
    await at(page, "w01-data");
    await configure(page, "Phiên bản app", "Bắt buộc cập nhật");
    await page.locator(".feed-card").first().click();
    await at(page, "w02-compose");
  });

  test("retry feed errors and check responsive frames", async ({ page }) => {
    await page.goto("/#w01-error");
    await button(page, "Thử lại").click();
    await at(page, "w01-data");
    for (const width of [360, 420, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of ["w01-data", "w02-compose"]) {
        await page.goto("/#" + route);
        await at(page, route);
        await expect(page.locator(".tools")).toBeVisible({ visible: width >= 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
    }
  });
});
