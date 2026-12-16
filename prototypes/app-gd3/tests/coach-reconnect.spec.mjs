import { expect, test } from "@playwright/test";
import { at, button, configure, open, phone, transition } from "./mobile.mjs";

const network = (page, online) => configure(page, "Mạng", online ? "Có mạng" : "Mất mạng");
const row = (page, name) => phone(page).locator(".hc-row").filter({ hasText: name });
const toast = page => phone(page).locator(".ht-toast");
const note = page => page.getByRole("textbox", { name: /Ghi chú/ });
const delivered = "Đã check-in cho Minh Quân · còn 2 buổi";

async function prepare(page, name, group) {
  await button(page, "Check-in cho " + name).tap();
  await at(page, "h02-confirm");
  await button(page, group).tap();
}

async function queueFirst(page) {
  await open(page, "h01-data");
  await network(page, false);
  await prepare(page, "Minh Quân", "Chân");
  await transition(page, "hc-submit", "h01-offline");
  await expect(row(page, "Minh Quân")).toContainText("Chờ mạng");
}

async function expectSingleDelivery(page) {
  const first = row(page, "Minh Quân");
  await expect(first).toHaveCount(1);
  await expect(first).toContainText("09:32 · Chân · còn 2 buổi");
}

test.describe("Mobile F-T2 reconnect and browser history", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
  });

  test("reconnection preserves a draft for a different customer", async ({ page }) => {
    await queueFirst(page);
    await prepare(page, "Thu Hà", "Lưng");
    const draft = "Giữ <b>lưng</b> & vai\nThêm một hiệp";
    await note(page).fill(draft);
    await network(page, true);
    await at(page, "h02-confirm");
    await expect(page.getByRole("dialog", { name: "Check-in cho Thu Hà" })).toBeVisible();
    await expect(button(page, "Lưng")).toHaveAttribute("aria-pressed", "true");
    await expect(note(page)).toHaveValue(draft);
    await expect(toast(page)).toHaveText(delivered);
    await transition(page, "hc-submit", "h03-done");
    await expect(row(page, "Thu Hà")).toContainText("17:30 · còn 9 buổi");
    await expect(row(page, "Minh Quân")).toContainText("09:30 · còn 2 buổi");
    await transition(page, "hc-history", "h04-data");
    await expectSingleDelivery(page);
    await row(page, "Thu Hà").first().tap();
    await at(page, "h05-hlv");
    await expect(phone(page).locator(".hc-kv span").filter({ hasText: "Giữ" })).toHaveJSProperty("textContent", draft);
  });

  for (const [tab, route] of [["hc-profile", "h06-admin"], ["hc-history", "h04-data"]]) {
    test(`delivery keeps ${route} open and announces the result`, async ({ page }) => {
      await queueFirst(page);
      await transition(page, tab, route);
      await network(page, true);
      await at(page, route);
      await expect(toast(page)).toHaveText(delivered);
      if (route === "h06-admin") await transition(page, "hc-history", "h04-data");
      await expectSingleDelivery(page);
    });
  }

  test("a background receipt does not replace the session being edited", async ({ page }) => {
    await queueFirst(page);
    await transition(page, "hc-history", "h04-data");
    await row(page, "Lan Anh").filter({ hasText: "07:05" }).tap();
    await transition(page, "hc-edit", "h02-confirm");
    await note(page).fill("Buổi sáng của Lan Anh");
    await network(page, true);
    await at(page, "h02-confirm");
    await expect(toast(page)).toHaveText(delivered);
    await transition(page, "hc-submit", "h05-hlv");
    await expect(phone(page)).toContainText("Lan Anh · Gói 24 buổi");
    await expect(phone(page)).toContainText("Buổi sáng của Lan Anh");
  });

  test("reconnection delivers each queued request once while viewing history", async ({ page }) => {
    await queueFirst(page);
    await prepare(page, "Thu Hà", "Lưng");
    await transition(page, "hc-submit", "h01-offline");
    await transition(page, "hc-history", "h04-data");
    await network(page, true);
    await at(page, "h04-data");
    await expect(toast(page)).toContainText(delivered);
    await expect(toast(page)).toContainText("Đã check-in cho Thu Hà · còn 9 buổi");
    await network(page, false);
    await network(page, true);
    await expectSingleDelivery(page);
    await expect(row(page, "Thu Hà").filter({ hasText: "09:32" })).toHaveCount(1);
    await expect(phone(page).locator(".sec-head").first()).toContainText("3 buổi");
  });

  test("rejection on H01 names the queued customer", async ({ page }) => {
    await queueFirst(page);
    await configure(page, "Gửi check-in", "Máy chủ từ chối");
    await network(page, true);
    await at(page, "h02-rejected");
    await expect(page.getByRole("alertdialog")).toHaveAccessibleName("Chưa check-in được cho Minh Quân");
    await transition(page, "hc-close", "h01-data");
    await expect(row(page, "Minh Quân")).toContainText("còn 3 buổi");
  });

  test("rejection leaves details open with the reason and no new receipt", async ({ page }) => {
    await queueFirst(page);
    await configure(page, "Gửi check-in", "Máy chủ từ chối");
    await transition(page, "hc-history", "h04-data");
    await row(page, "Lan Anh").filter({ hasText: "07:05" }).tap();
    await at(page, "h05-hlv");
    await network(page, true);
    await at(page, "h05-hlv");
    await expect(phone(page)).toContainText("Lan Anh · Gói 24 buổi");
    await expect(toast(page)).toContainText("Chưa check-in được cho Minh Quân");
    await expect(toast(page)).toContainText("Gói này đã hết buổi hoặc chưa được xác nhận. Liên hệ admin để kiểm tra gói.");
    await transition(page, "hc-history", "h04-data");
    await expect(row(page, "Minh Quân")).toHaveCount(0);
    await transition(page, "hc-list", "h01-data");
    await expect(row(page, "Minh Quân")).toContainText("còn 3 buổi");
  });

  test("Back after creation returns to the list with one receipt", async ({ page }) => {
    await open(page, "h01-data");
    await prepare(page, "Minh Quân", "Chân");
    await transition(page, "hc-submit", "h03-done");
    await page.goBack();
    await at(page, "h01-data");
    await expect(row(page, "Minh Quân")).toContainText("còn 2 buổi");
    await transition(page, "hc-history", "h04-data");
    await expectSingleDelivery(page);
  });

  test("D2 Back after editing returns to history with the saved detail", async ({ page }) => {
    await open(page, "h04-data");
    await row(page, "Minh Quân").tap();
    await transition(page, "hc-edit", "h02-confirm");
    await button(page, "Ngực").tap();
    await button(page, "Lưu thay đổi").tap();
    await at(page, "h05-hlv");
    await expect(phone(page)).toContainText("Chân, Bụng, Ngực");
    await expect(phone(page)).toContainText("2 buổi");
    await page.goBack();
    await at(page, "h04-data");
    await expect(row(page, "Minh Quân")).toContainText("Chân, Bụng, Ngực · còn 2 buổi");
  });

  test("Back after queueing leaves one immutable request to retry", async ({ page }) => {
    await queueFirst(page);
    await page.goBack();
    await at(page, "h01-offline");
    await expect(row(page, "Minh Quân")).toContainText("Chờ mạng");
    await network(page, true);
    await at(page, "h03-done");
    await transition(page, "hc-history", "h04-data");
    await expectSingleDelivery(page);
  });

  for (const [customer, sheet, remaining] of [
    ["Lan Anh", "h02-already-today", 6], ["Ngọc Mai", "h02-last-session", 0],
  ]) {
    test(`Back skips the completed ${sheet} sheet`, async ({ page }) => {
      await open(page, "h01-data");
      if (sheet === "h02-already-today") await row(page, customer).tap();
      else await button(page, "Check-in cho " + customer).tap();
      await at(page, sheet);
      await button(page, "Chân").tap();
      await transition(page, "hc-submit", "h03-done");
      await page.goBack();
      await at(page, "h01-data");
      await transition(page, "hc-history", "h04-data");
      await expect(row(page, customer).first()).toContainText(`09:32 · Chân · còn ${remaining} buổi`);
    });
  }
});
