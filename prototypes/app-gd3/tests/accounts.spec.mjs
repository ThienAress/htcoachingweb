import { test, expect } from "@playwright/test";
import { phone, action, button, at, open, configure, transition } from "./mobile.mjs";

const changeType = (page, type) => configure(page, "Loại tài khoản", type);
const changePackage = (page, value) => configure(page, "Gói của khách chưa có gói", value);
const customer = ["Hôm nay", "Bữa ăn", "Chụp", "Thông báo", "Tôi"];
const limited = ["Hôm nay", "Bữa ăn", "Thông báo", "Tôi"];
const staff = ["Check-in", "Lịch sử", "Tôi"];

async function expectAccount(page, account, tabs) {
  await expect(phone(page)).toHaveAttribute("data-account", account);
  await expect(phone(page).locator(".ht-tab")).toHaveText(tabs);
}

test.beforeEach(async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
});

test.describe("Mobile account types", () => {
  test("Overview starts each flow with the account of its first screen", async ({ page }) => {
    for (const [route, account] of [["a03-fitness", "fitness"], ["a03-no-package", "nopkg"], ["h01-data", "hlv"]]) {
      await page.goto("/#overview");
      await page.locator(`.flow [data-start="${route}"]`).tap();
      await expect(phone(page)).toHaveAttribute("data-route", route);
      await expect(phone(page)).toHaveAttribute("data-account", account);
    }
  });

  test("switching type resets data and starts the right tab bar", async ({ page }) => {
    await open(page);
    for (const [type, account, route, tabs] of [
      ["Tự theo dõi", "fitness", "a03-fitness", customer],
      ["Chưa có gói", "nopkg", "a03-no-package", limited],
      ["HLV", "hlv", "h01-data", staff],
      ["Admin", "admin", "h01-data", staff],
      ["Khách coaching", "coaching", "a03-data", customer],
    ]) {
      await changeType(page, type);
      await at(page, route);
      await expectAccount(page, account, tabs);
    }
    await changeType(page, "Chưa có gói");
    await changePackage(page, "Chờ xác nhận");
    await configure(page, "Gửi check-in", "Máy chủ từ chối");
    await button(page, "Bảng điều khiển").tap();
    await button(page, "Đặt lại dữ liệu").tap();
    await at(page, "a03-data");
    await button(page, "Bảng điều khiển").tap();
    for (const name of ["Loại tài khoản", "Gói của khách chưa có gói", "Gửi check-in"]) {
      const field = page.getByRole("group", { name, exact: true });
      await expect(field.getByRole("radio").first()).toBeChecked();
    }
  });

  for (const [start, profile, destination] of [
    ["a03-fitness", "a11-fitness", "a02-fitness"],
    ["h01-data", "h06-admin", "h01-data"],
    ["h06-admin", "h06-admin", "h01-data"],
  ]) {
    test(`login from ${start} keeps the account through sign-out`, async ({ page }) => {
      await open(page, start);
      await phone(page).getByRole("link", { name: "Tôi" }).tap();
      await at(page, profile);
      await transition(page, "logout", "a01-default");
      await transition(page, "google", "a01-signing-in");
      await at(page, destination);
      if (start === "a03-fitness") {
        await expect(action(page, "accept")).toBeDisabled();
        await transition(page, "skip", "a03-fitness");
        await transition(page, "capture", "a02-fitness");
        await page.getByRole("checkbox", { name: /Lưu ảnh/ }).tap();
        await transition(page, "accept", "a03-fitness");
        await transition(page, "capture", "a04-camera");
      } else {
        await expectAccount(page, start === "h06-admin" ? "admin" : "hlv", staff);
      }
    });
  }

  test("package status is respected on login, including first consent", async ({ page }) => {
    await open(page, "a03-pending");
    for (const route of ["a03-pending", "a03-confirmed"]) {
      if (route === "a03-confirmed") await changePackage(page, "Vừa được xác nhận");
      await button(page, "Bảng điều khiển").tap();
      await page.locator('dialog [data-start="a01-default"]').tap();
      await at(page, "a01-default");
      await transition(page, "google", "a01-signing-in");
      if (route === "a03-confirmed") {
        await at(page, "a02-default");
        await page.getByRole("checkbox", { name: /Gửi ảnh/ }).tap();
        await action(page, "accept").tap();
      }
      await at(page, route);
    }
  });
});

test.describe("Mobile F-S1", () => {
  for (const offline of [false, true]) {
    test(`save a private meal and open both lists, offline=${offline}`, async ({ page }) => {
      await open(page, "a03-fitness");
      if (offline) await configure(page, "Mạng", "Mất mạng");
      await transition(page, "capture", "a04-camera");
      await expect(phone(page)).toHaveAttribute("data-account", "fitness");
      await transition(page, "shutter", "a05-fitness");
      const note = "Bữa <b>nhẹ</b> & rau";
      await page.locator("#meal-note").fill(note);
      await expect(phone(page)).not.toContainText("HLV");
      await button(page, "Lưu vào nhật ký").tap();
      await at(page, "a03-fitness");
      await expect(phone(page).locator(".ht-toast")).toHaveText("Đã lưu vào nhật ký.");
      if (offline) await configure(page, "Mạng", "Có mạng");
      for (const route of ["a03-fitness", "a07-fitness"]) {
        if (route === "a07-fitness") await transition(page, "meals", route);
        const first = phone(page).locator(".ht-meal").first();
        await expect(first.locator(".ht-chip")).toHaveText("Đã lưu");
        await expect(first.locator(".ht-meal__meta")).toHaveText(note);
        await first.tap();
        await at(page, "a08-fitness");
        await expect(phone(page).locator(".kv")).toContainText(note);
        await expect(phone(page)).toContainText("Bữa ăn này chỉ lưu trong nhật ký của bạn.");
        await expect(phone(page).locator(".cmt, .wait-card")).toHaveCount(0);
        await transition(page, "detail-back", route);
      }
      await action(page, "notifications").tap();
      await expect(phone(page).locator(".ht-toast")).toHaveText("Màn này có ở bản thử sau.");
      await transition(page, "profile", "a11-fitness");
      await expect(phone(page)).not.toContainText("Buổi tập");
      const reminders = page.getByRole("switch", { name: "Nhắc chụp bữa ăn" });
      await reminders.tap();
      await expect(reminders).not.toBeChecked();
      await transition(page, "devices", "a12-list");
      await transition(page, "profile", "a11-fitness");
    });
  }
});

test.describe("Mobile F-N1", () => {
  test("package control drives all five states, read-only meals and coaching tabs", async ({ page }) => {
    await open(page);
    await changeType(page, "Chưa có gói");
    for (const [value, route] of [
      ["Chờ xác nhận", "a03-pending"], ["Đang phân công HLV", "a03-assigning"],
      ["Chưa có gói", "a03-no-package"], ["Không hoạt động", "a03-inactive"],
      ["Vừa được xác nhận", "a03-confirmed"],
    ]) {
      await changePackage(page, value);
      await at(page, route);
      await expectAccount(page, "nopkg", route === "a03-confirmed" ? customer : limited);
      if (route === "a03-pending" || route === "a03-assigning") {
        await expect(phone(page).locator(".step--done")).toHaveCount(route === "a03-pending" ? 1 : 2);
        await expect(phone(page).locator(".step--now")).toContainText("Đang chờ");
      }
      if (route === "a03-no-package") {
        await action(page, "packages").tap();
        await expect(phone(page).locator(".ht-toast")).toContainText("website");
        await action(page, "meals").tap();
        await expect(phone(page).locator(".ht-toast")).toHaveText("Màn này có ở bản thử sau.");
      }
      if (route === "a03-inactive") {
        await transition(page, "meals", "a07-data");
        await expectAccount(page, "nopkg", limited);
        await phone(page).locator(".ht-meal").first().tap();
        await at(page, "a08-reviewed");
        await transition(page, "detail-back", "a07-data");
        await transition(page, "home", route);
      }
    }
    await expect(action(page, "notifications").locator(".ht-tab__dot")).toHaveCount(1);
    await transition(page, "notifications", "a10-data");
    await transition(page, "home", "a03-confirmed");
    await transition(page, "capture", "a04-camera");
    await transition(page, "shutter", "a05-meal");
    await transition(page, "send", "a05-sending");
    await at(page, "a05-sent");
  });
});
