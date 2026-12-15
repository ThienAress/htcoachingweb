import { test, expect } from "@playwright/test";

const phone = page => page.locator(".stage .phone");
const action = (page, key) => phone(page).locator(`[data-action="${key}"]`);
const button = (page, name) => page.getByRole("button", { name, exact: true });

async function at(page, route) {
  const hash = route + (page.viewportSize().width === 360 ? "--android" : "") + "--panel";
  await expect(phone(page)).toHaveAttribute("data-route", hash);
  await expect(page).toHaveURL(new RegExp("#" + hash + "$"));
}

async function open(page, route = "a03-data") {
  const platform = page.viewportSize().width === 360 ? "--android" : "";
  await page.goto("/#" + route + platform + "--panel");
  await at(page, route);
}

async function configure(page, field, value) {
  await button(page, "Bảng điều khiển").tap();
  const panel = page.locator("dialog");
  const group = panel.getByRole("group", { name: field, exact: true });
  await group.getByRole("radio", { name: value, exact: true }).check();
  await panel.getByRole("button", { name: "Đóng" }).tap();
  await expect(panel).toBeHidden();
}

async function transition(page, key, route) {
  await action(page, key).tap();
  await at(page, route);
}

test.beforeEach(async ({ page }) => {
  await page.route("https://fonts.googleapis.com/**", route => route.fulfill({ contentType: "text/css", body: "" }));
});

test.describe("Mobile F-C1", () => {
  test("three taps send lunch, Back skips the automatic step", async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
      window.taps = 0;
      document.addEventListener("click", () => window.taps++, true);
    });
    await expect(phone(page).locator(".ht-tab")).toHaveText(["Hôm nay", "Bữa ăn", "Chụp", "Thông báo", "Tôi"]);
    await transition(page, "capture", "a04-camera");
    await transition(page, "shutter", "a05-meal");
    await expect(phone(page).getByRole("radio", { name: /Trưa/ })).toBeChecked();
    await transition(page, "send", "a05-sending");
    await expect(phone(page).getByRole("button", { name: /Đang gửi/ })).toBeDisabled();
    await at(page, "a05-sent");
    expect(await page.evaluate(() => window.taps)).toBe(3);
    await expect(phone(page).locator(".ht-meal").first()).toContainText("Bữa trưa · 12:30");
    await expect(phone(page).locator(".ht-toast")).toContainText("Đã gửi bữa trưa cho HLV");
    await page.goBack();
    await at(page, "a05-meal");
    await page.goBack();
    await at(page, "a04-camera");
  });

  for (const choice of ["allow", "deny"]) {
    test("camera permission " + choice, async ({ page }) => {
      await open(page);
      await configure(page, "Quyền camera", "Chưa hỏi");
      await transition(page, "capture", "a04-explain");
      await transition(page, "ask", "a04-system-dialog");
      const dialog = page.getByRole("alertdialog");
      await expect(dialog.locator("button").first()).toBeFocused();
      await page.keyboard.press("Escape");
      await at(page, "a04-explain");
      await expect(action(page, "ask")).toBeFocused();
      await transition(page, "ask", "a04-system-dialog");
      if (choice === "allow") {
        await transition(page, "allow", "a04-camera");
      } else {
        await transition(page, "deny", "a04-denied");
        await action(page, "settings").tap();
        await expect(phone(page).locator(".ht-toast")).toContainText("quyền camera");
        await transition(page, "gallery", "a05-meal");
      }
    });
  }

  test("without a camera, pick the next illustration", async ({ page }) => {
    await open(page);
    await configure(page, "Máy có camera", "Không");
    await transition(page, "capture", "a04-no-camera");
    await transition(page, "gallery", "a05-meal");
  });

  for (const [issue, route] of [["Quá lớn", "a05-too-large"], ["Sai định dạng", "a05-bad-format"]]) {
    test("retake " + issue, async ({ page }) => {
      await open(page, "a05-meal");
      await phone(page).locator(".ht-seg__opt").last().tap();
      await configure(page, "Ảnh vừa chụp", issue);
      await transition(page, "retake", "a04-camera");
      await transition(page, "shutter", route);
      await expect(button(page, "Gửi cho HLV")).toBeDisabled();
      await transition(page, "retake", "a04-camera");
      await configure(page, "Ảnh vừa chụp", "Bình thường");
      await transition(page, "shutter", "a05-meal");
      await expect(phone(page).getByRole("radio", { name: /Phụ/ })).toBeChecked();
      await expect(phone(page).locator(".shot img")).toHaveAttribute("src", /bun-bo.svg$/);
    });
  }

  test("offline queue resumes, empties and hides the network bar", async ({ page }) => {
    await open(page, "a05-meal");
    await configure(page, "Mạng", "Mất mạng");
    await at(page, "a05-offline");
    await expect(action(page, "send")).toHaveText("Lưu vào hàng đợi");
    await transition(page, "send", "a03-offline");
    await expect(phone(page).locator(".ht-chip").first()).toHaveText("Chờ mạng");
    await transition(page, "queue", "a06-waiting");
    await configure(page, "Mạng", "Có mạng");
    await at(page, "a06-uploading");
    await at(page, "a06-empty");
    await expect(phone(page).locator(".ht-netbar")).toHaveText("Đã có mạng lại");
    await expect(phone(page).locator(".ht-toast")).toHaveText("Đã gửi 1 ảnh trong hàng đợi");
    await expect(phone(page).locator(".ht-netbar")).toBeHidden();
  });

  test("expired session keeps photo, meal and literal draft through login", async ({ page }) => {
    await open(page, "a04-camera");
    await transition(page, "shutter", "a05-meal");
    await transition(page, "retake", "a04-camera");
    await transition(page, "shutter", "a05-meal");
    const photo = await phone(page).locator(".shot img").getAttribute("src");
    await phone(page).locator(".ht-seg__opt").last().tap();
    const input = phone(page).getByRole("textbox");
    await input.tap();
    await at(page, "a05-note");
    await input.fill("a".repeat(205));
    await expect(phone(page).locator("[data-counter]")).toHaveText("200/200");
    const note = "Thêm <b>rau</b> & cơm";
    await input.fill(note);
    await expect(phone(page).locator("[data-counter]")).toHaveText(note.length + "/200");
    await configure(page, "Phiên đăng nhập", "Hết hạn");
    await transition(page, "send", "a16-draft-kept");
    await expect(action(page, "login")).toBeFocused();
    await expect(phone(page).locator(".ht-textarea")).toHaveText(note);
    await transition(page, "defer", "a05-note");
    await expect(action(page, "send")).toBeFocused();
    await expect(input).toHaveValue(note);
    await transition(page, "send", "a16-draft-kept");
    await transition(page, "login", "a16-sign-in");
    await button(page, "Tiếp tục với Google").tap();
    await at(page, "a05-sent");
    const meal = phone(page).locator(".ht-meal").first();
    await expect(meal).toContainText("Bữa phụ · 12:30");
    await expect(meal).toContainText(note);
    await expect(meal.locator("img")).toHaveAttribute("src", photo);
  });

  test("other tabs, offline camera, reset and queue retry", async ({ page }) => {
    await open(page);
    for (const index of [1, 3, 4]) {
      await phone(page).locator(".ht-tab").nth(index).tap();
      await expect(phone(page).locator(".ht-toast")).toHaveText("Màn này có ở bản thử sau.");
    }
    await configure(page, "Mạng", "Mất mạng");
    await transition(page, "capture", "a04-camera");
    await expect(phone(page).locator(".ht-netbar")).toHaveText("Đang mất mạng");
    await button(page, "Bảng điều khiển").tap();
    await button(page, "Đặt lại dữ liệu").tap();
    await at(page, "a03-data");
    await expect(phone(page).locator(".ht-netbar")).toHaveCount(0);
    await open(page, "a06-failed");
    await transition(page, "retry", "a06-uploading");
  });
});

test.describe("Web controls", () => {
  test("1280px toolbar keeps a progress preview paused across variants", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1040 });
    await page.clock.install();
    await page.goto("/#a05-sending");
    await page.getByRole("switch", { name: "Tối" }).click();
    await page.clock.fastForward(2000);
    await expect(phone(page)).toHaveAttribute("data-route", "a05-sending--dark");
    await expect(phone(page).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "64");
    await expect(page.locator(".tools")).toBeInViewport({ ratio: 1 });
    const frame = await phone(page).boundingBox();
    expect(frame.x + frame.width / 2).toBe(640);
    expect(frame.y + frame.height).toBeLessThanOrEqual(1040);
  });

  test("Back across state selections restores the previous fixture", async ({ page }) => {
    await page.goto("/#a06-waiting");
    await page.locator(".picker button").click();
    await page.locator('[data-open="a06-empty"]').click();
    await expect(phone(page)).toHaveAttribute("data-route", "a06-empty");
    await page.goBack();
    await expect(phone(page)).toHaveAttribute("data-route", "a06-waiting");
    await expect(phone(page).locator(".ht-netbar")).toHaveText("Đang mất mạng");
    await expect(phone(page).locator(".ht-meal")).toHaveCount(2);
  });

  test("toolbar state picker, clipboard, variants and account links", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/#a03-data");
    const trigger = page.locator(".picker button");
    await trigger.click();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#a03-error$/);
    await trigger.click();
    await page.getByRole("option", { name: "Có dữ liệu" }).click();
    await page.getByRole("switch", { name: "Tối" }).click();
    await page.getByRole("switch", { name: "Android" }).click();
    await page.getByRole("switch", { name: "Chữ 200%" }).click();
    await expect(page).toHaveURL(/#a03-data--dark--android--tx2$/);
    await expect(phone(page)).toHaveCSS("width", "360px");
    await expect(phone(page)).toHaveCSS("height", "800px");
    await button(page, "Sao chép").click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("#a03-data--dark--android--tx2");
    await button(page, "Bảng điều khiển").click();
    await expect(page.locator("dialog fieldset")).toHaveCount(8);
    await page.getByRole("radio", { name: "iPhone" }).check();
    await page.keyboard.press("Escape");
    await expect(phone(page)).toHaveCSS("width", "390px");
    await expect(phone(page)).toHaveCSS("height", "844px");
    await page.locator(".return").click();
    await page.locator('.links a[href^="#a03-fitness"]').click();
    await expect(phone(page)).toHaveAttribute("data-account", "fitness");
    await expect(phone(page)).toHaveText("Chưa dựng");
    await page.goto("/#unknown");
    await expect(page.locator(".overview")).toContainText("Không tìm thấy màn này.");
  });
});

test.describe("iOS short display", () => {
  test("420px full screen panel leaves photo error actions reachable", async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 664 });
    await open(page, "a05-too-large");
    await expect(page.locator(".tools")).toBeHidden();
    await expect(phone(page)).toHaveCSS("width", "420px");
    await expect(action(page, "retake")).toBeInViewport({ ratio: 1 });
    await expect(action(page, "gallery")).toBeInViewport({ ratio: 1 });
    const panel = await button(page, "Bảng điều khiển").boundingBox();
    const gallery = await action(page, "gallery").boundingBox();
    expect(panel.y + panel.height).toBeLessThanOrEqual(gallery.y);
    await transition(page, "gallery", "a05-meal");
  });

  test("tabs and submit remain reachable at 390×664", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto("/#a03-data");
    const bar = page.locator(".ht-tabbar");
    await expect(bar).toBeVisible();
    const rect = await bar.boundingBox();
    expect(rect.y + rect.height).toBe(664);
    await action(page, "capture").tap();
    const shutter = action(page, "shutter");
    await expect(shutter).toBeInViewport({ ratio: 1 });
    expect((await shutter.boundingBox()).y).toBeGreaterThan(500);
    await action(page, "shutter").tap();
    await expect(action(page, "send")).toBeInViewport({ ratio: 1 });
    await action(page, "send").tap();
    await expect(phone(page)).toHaveAttribute("data-route", "a05-sending");
  });
});
