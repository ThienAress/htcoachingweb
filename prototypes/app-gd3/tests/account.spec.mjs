import { test, expect } from "@playwright/test";
import { phone, action, button, at, open, configure, transition } from "./mobile.mjs";

test.beforeEach(async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
});

test.describe("Mobile F-C4", () => {
  test("sign in and consent by purpose", async ({ page }) => {
    await open(page, "a01-default");
    await transition(page, "google", "a01-signing-in");
    await expect(button(page, "Đang đăng nhập…")).toBeDisabled();
    await expect(action(page, "apple")).toBeDisabled();
    await at(page, "a02-default");
    const required = page.getByRole("checkbox", { name: /Gửi ảnh/ });
    const optional = page.getByRole("checkbox", { name: /Nhắc chụp/ });
    await expect(required).not.toBeChecked();
    await expect(optional).not.toBeChecked();
    await optional.check();
    await expect(button(page, "Đồng ý và tiếp tục")).toBeDisabled();
    await required.check();
    await at(page, "a02-agreed");
    await expect(optional).toBeChecked();
    await required.uncheck();
    await at(page, "a02-default");
    await required.check();
    await transition(page, "accept", "a03-data");
    await transition(page, "profile", "a11-default");
    await transition(page, "privacy", "a13-default");
    await expect(action(page, "reminders")).toBeChecked();
  });

  for (const [result, route] of [
    ["Hủy", "a01-cancelled"], ["Lỗi mạng", "a01-network-error"],
    ["Apple chưa liên kết", "a01-apple-unlinked"], ["Tài khoản HLV", "a01-staff-account"],
  ]) {
    test(result, async ({ page }) => {
      await open(page, "a01-default");
      await configure(page, "Kết quả đăng nhập", result);
      const provider = route === "a01-apple-unlinked" ? "apple" : "google";
      await transition(page, provider, "a01-signing-in");
      await at(page, route);
      if (provider === "apple") {
        await transition(page, "google", "a01-signing-in");
        await at(page, "a02-default");
      }
      if (route === "a01-staff-account") await transition(page, "logout", "a01-default");
    });
  }

  test("defer consent and enable sharing when taking a photo", async ({ page }) => {
    await open(page, "a02-default");
    await transition(page, "skip", "a03-data");
    await transition(page, "meals", "a07-data");
    await transition(page, "capture", "a02-withdrawn");
    await transition(page, "restore", "a04-camera");
  });
});

test.describe("Mobile F-C5", () => {
  for (const failure of [false, true]) {
    test(failure ? "deletion error and retry" : "delete account and sign out", async ({ page }) => {
      await open(page);
      await transition(page, "profile", "a11-default");
      if (failure) await configure(page, "Xóa tài khoản", "Lỗi");
      await transition(page, "consequences", "a14-consequences");
      await expect(phone(page)).toContainText("[SỐ NGÀY]");
      await transition(page, "reauth", "a14-reauth");
      await expect(button(page, "Tiếp tục với Google")).toBeFocused();
      await transition(page, "verify", "a14-confirm");
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await transition(page, "delete", "a14-processing");
      await expect(button(page, "Quay lại")).toHaveCount(0);
      if (failure) {
        await at(page, "a14-error");
        await expect(phone(page).getByRole("alert")).toContainText("vẫn còn nguyên");
        await configure(page, "Xóa tài khoản", "Thành công");
        await transition(page, "delete", "a14-processing");
      }
      await at(page, "a14-done");
      await expect(phone(page)).toContainText("[SỐ NGÀY]");
      await transition(page, "logout", "a01-default");
      await button(page, "Bảng điều khiển").tap();
      await expect(page.getByRole("radio", { name: "Hết hạn" })).toBeChecked();
    });
  }

  test("cancel reauthentication and final confirmation", async ({ page }) => {
    await open(page, "a14-consequences");
    await transition(page, "reauth", "a14-reauth");
    await page.keyboard.press("Escape");
    await at(page, "a14-consequences");
    await expect(action(page, "reauth")).toBeFocused();
    await transition(page, "reauth", "a14-reauth");
    await transition(page, "verify", "a14-confirm");
    await button(page, "Hủy").tap();
    await at(page, "a14-consequences");
    await button(page, "Giữ tài khoản").tap();
    await at(page, "a11-default");
  });

  test("only other devices can be signed out, with retry and reset", async ({ page }) => {
    await open(page, "a11-default");
    await transition(page, "devices", "a12-list");
    const devices = phone(page).getByRole("listitem");
    await expect(devices).toHaveCount(3);
    await expect(devices.filter({ hasText: "Máy này" }).getByRole("button")).toHaveCount(0);
    await configure(page, "Đăng xuất thiết bị", "Lỗi");
    await button(page, "Đăng xuất Điện thoại Android").tap();
    await at(page, "a12-error");
    await expect(devices).toHaveCount(3);
    await configure(page, "Đăng xuất thiết bị", "Thành công");
    await button(page, "Thử lại đăng xuất Điện thoại Android").tap();
    await at(page, "a12-revoked");
    await expect(devices.filter({ hasText: "Android" })).toHaveCount(0);
    await expect(phone(page).getByRole("status")).toContainText("Đã đăng xuất Điện thoại Android");
    await transition(page, "profile", "a11-default");
    await expect(action(page, "devices")).toContainText("2 thiết bị");
    await transition(page, "devices", "a12-list");
    await button(page, "Đăng xuất mọi thiết bị khác").tap();
    await expect(devices).toHaveCount(1);
    await button(page, "Bảng điều khiển").tap();
    await button(page, "Đặt lại dữ liệu").tap();
    await transition(page, "profile", "a11-default");
    await transition(page, "devices", "a12-list");
    await expect(devices).toHaveCount(3);
  });

  test("withdraw, defer and restore consent", async ({ page }) => {
    await open(page);
    await transition(page, "profile", "a11-default");
    await transition(page, "privacy", "a13-default");
    await transition(page, "sharing", "a13-withdraw");
    await button(page, "Giữ nguyên").tap();
    await at(page, "a13-default");
    await expect(action(page, "sharing")).toBeChecked();
    await expect(action(page, "sharing")).toBeFocused();
    await transition(page, "sharing", "a13-withdraw");
    await transition(page, "withdraw", "a13-default");
    await expect(action(page, "sharing")).not.toBeChecked();
    await transition(page, "profile", "a11-default");
    await transition(page, "home", "a03-data");
    await transition(page, "capture", "a02-withdrawn");
    await button(page, "Để sau").tap();
    await at(page, "a03-data");
    await transition(page, "capture", "a02-withdrawn");
    await transition(page, "restore", "a04-camera");
    await transition(page, "home", "a03-data");
    await transition(page, "capture", "a04-camera");
  });

  test("queued photos are cancelled only on withdrawal", async ({ page }) => {
    await open(page, "a03-offline");
    await transition(page, "profile", "a11-default");
    await transition(page, "privacy", "a13-default");
    await transition(page, "sharing", "a13-withdraw");
    await expect(page.getByRole("alertdialog")).toContainText("Ảnh chờ gửi sẽ bị hủy.");
    await transition(page, "withdraw", "a13-default");
    await transition(page, "profile", "a11-default");
    await transition(page, "home", "a03-data");
    await expect(action(page, "queue")).toHaveCount(0);
  });

  for (const suffix of ["", "--tx2"]) {
    test("profile version clears the tab bar " + suffix, async ({ page }) => {
      await page.setViewportSize({ width: page.viewportSize().width, height: 664 });
      const platform = page.viewportSize().width === 360 ? "--android" : "";
      await page.goto("/#a11-default" + suffix + platform);
      await phone(page).getByRole("link", { name: /Trợ giúp và liên hệ/ }).tap();
      await expect(phone(page).locator(".ht-toast")).toHaveText("Màn này có ở bản thử sau.");
      const list = phone(page).locator(".profile-list");
      await list.evaluate(node => { node.scrollTop = node.scrollHeight; });
      const version = phone(page).getByText("Phiên bản 1.0.0");
      await expect(version).toBeInViewport({ ratio: 1 });
      const rect = await version.boundingBox();
      const camera = await phone(page).locator(".ht-capture").boundingBox();
      expect(rect.y + rect.height).toBeLessThanOrEqual(camera.y);
    });
  }
});

test.describe("Mobile A15", () => {
  test("reset returns the account and all four controls to their defaults", async ({ page }) => {
    await open(page, "a02-withdrawn");
    await button(page, "Để sau").tap();
    await at(page, "a03-data");
    await configure(page, "Kết quả đăng nhập", "Hủy");
    await configure(page, "Xóa tài khoản", "Lỗi");
    await configure(page, "Đăng xuất thiết bị", "Lỗi");
    await configure(page, "Phiên đăng nhập", "Hết hạn");
    await configure(page, "Phiên bản app", "Bắt buộc cập nhật");
    await at(page, "a15-required");
    await button(page, "Bảng điều khiển").tap();
    await button(page, "Đặt lại dữ liệu").tap();
    await at(page, "a03-data");
    await button(page, "Bảng điều khiển").tap();
    const panel = page.locator("dialog");
    for (const [field, value] of [
      ["Kết quả đăng nhập", "Thành công"], ["Phiên bản app", "Mới"], ["Xóa tài khoản", "Thành công"],
      ["Đăng xuất thiết bị", "Thành công"], ["Phiên đăng nhập", "Còn hiệu lực"],
    ]) {
      const group = panel.getByRole("group", { name: field, exact: true });
      await expect(group.getByRole("radio", { name: value, exact: true })).toBeChecked();
    }
    await panel.getByRole("button", { name: "Đóng" }).tap();
    await transition(page, "capture", "a04-camera");
  });

  test("required update waits for the lock notification and resumes the reviewed meal", async ({ page }) => {
    await open(page, "lock-review");
    await configure(page, "Phiên bản app", "Bắt buộc cập nhật");
    await at(page, "lock-review");
    await expect(action(page, "notice")).toContainText("HLV đã nhận xét bữa ăn");
    await transition(page, "notice", "a15-required");
    await configure(page, "Phiên bản app", "Mới");
    await at(page, "a08-reviewed");
    await expect(phone(page).locator(".cmt-text")).toHaveText(
      "Đĩa cân đối, đủ đạm. Lần sau thêm rau xanh và bớt nửa phần cơm nhé."
    );
    await transition(page, "detail-back", "a03-data");
  });

  test("required update blocks navigation, keeps queue and allows the panel", async ({ page }) => {
    await open(page, "a03-offline");
    await transition(page, "queue", "a06-waiting");
    await configure(page, "Phiên bản app", "Bắt buộc cập nhật");
    await at(page, "a15-required");
    await page.keyboard.press("Escape");
    await page.goBack();
    await at(page, "a15-required");
    await action(page, "update").tap();
    await expect(phone(page).locator(".ht-toast")).toContainText("mô phỏng cập nhật");
    await configure(page, "Phiên bản app", "Mới");
    await at(page, "a06-waiting");
    await expect(phone(page).locator(".ht-meal")).toHaveCount(1);
    await configure(page, "Mạng", "Có mạng");
    await at(page, "a06-uploading");
    await at(page, "a06-empty");
  });

  test("recommended update appears on Today once", async ({ page }) => {
    await open(page, "a11-default");
    await configure(page, "Phiên bản app", "Khuyến nghị cập nhật");
    await at(page, "a11-default");
    await transition(page, "home", "a15-recommended");
    await action(page, "update").tap();
    await expect(phone(page).locator(".ht-toast")).toContainText("mô phỏng cập nhật");
    await button(page, "Để sau").tap();
    await at(page, "a03-data");
    await transition(page, "meals", "a07-data");
    await transition(page, "home", "a03-data");
  });
});

test.describe("Web account", () => {
  for (const route of ["a01-default", "a11-default"]) {
    test("start " + route + " from Overview", async ({ page }) => {
      await page.goto("/");
      await page.locator(`.flow button[data-start="${route}"]`).click();
      await expect(phone(page)).toHaveAttribute("data-route", route);
      await expect(phone(page).locator(".placeholder")).toHaveCount(0);
    });
  }

  test("required update preserves a draft across toolbar changes", async ({ page }) => {
    await page.goto("/#a05-note");
    const note = phone(page).getByRole("textbox");
    await note.fill("Bữa trưa với rau");
    const change = async value => {
      await button(page, "Bảng điều khiển").click();
      await page.getByRole("radio", { name: value, exact: true }).check();
      await page.locator("dialog").getByRole("button", { name: "Đóng" }).click();
    };
    await change("Bắt buộc cập nhật");
    await page.getByRole("switch", { name: "Tối" }).click();
    await expect(phone(page)).toHaveAttribute("data-route", "a15-required--dark");
    await change("Mới");
    await expect(phone(page)).toHaveAttribute("data-route", "a05-note--dark");
    await expect(note).toHaveValue("Bữa trưa với rau");
  });
});
