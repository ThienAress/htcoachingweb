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

  test("meal history shows the meal saved to the offline queue", async ({ page }) => {
    await open(page, "a05-meal");
    await phone(page).locator(".ht-seg__opt").last().tap();
    await configure(page, "Mạng", "Mất mạng");
    await transition(page, "send", "a03-offline");
    await transition(page, "meals", "a07-offline");
    const snack = phone(page).locator(".ht-meal").filter({ hasText: "Bữa phụ · 12:30" });
    await expect(snack.locator(".ht-chip")).toHaveText("Chờ mạng");
    await expect(snack).toContainText("Sẽ tự gửi khi có mạng");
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
    await phone(page).getByRole("link", { name: "Xem", exact: true }).tap();
    await at(page, "a08-waiting");
    await expect(phone(page).locator(".kv")).toContainText(note);
    await expect(phone(page).locator(".shot img").first()).toHaveAttribute("src", photo);
  });

  test("other tabs, offline camera, reset and queue retry", async ({ page }) => {
    await open(page);
    await phone(page).locator(".ht-tab").nth(1).tap();
    await at(page, "a07-data");
    await phone(page).locator(".ht-tab").nth(3).tap();
    await at(page, "a10-data");
    await phone(page).locator(".ht-tab").nth(4).tap();
    await expect(phone(page).locator(".ht-toast")).toHaveText("Màn này có ở bản thử sau.");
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

test.describe("Mobile F-C2", () => {
  test("lock notice is neutral and opens the reviewed lunch", async ({ page }) => {
    await open(page, "lock-review");
    const lock = phone(page).locator(".lock-screen");
    await expect(lock).toHaveText(/^[\s\S]*14:05\s*HTCOACHING\s*HLV đã nhận xét bữa ăn\s*$/);
    await expect(lock).not.toContainText(/Đĩa|cơm|Khoa|bữa trưa|Ghi chú/);
    await expect(lock.locator('img[src*="food"]')).toHaveCount(0);
    await transition(page, "notice", "a08-reviewed");
    await expect(phone(page).locator(".cmt-text")).toContainText("Đĩa cân đối, đủ đạm.");
    await transition(page, "detail-back", "a03-data");
  });

  test("read individual notices, open the plan and mark all after a reset", async ({ page }) => {
    await open(page);
    const dot = phone(page).locator(".ht-tab__dot");
    const unread = phone(page).locator(".ht-notif.is-unread");
    await expect(dot).toHaveCount(1);
    await transition(page, "notifications", "a10-data");
    await expect(unread).toHaveCount(2);
    await unread.first().tap();
    await at(page, "a08-reviewed");
    await expect(phone(page).locator("h1")).toHaveText("Bữa trưa");
    await transition(page, "detail-back", "a10-data");
    await expect(unread).toHaveCount(1);
    await expect(unread).toContainText("Gói huấn luyện");
    await expect(dot).toHaveCount(1);
    await unread.tap();
    await at(page, "a03-data");
    await expect(dot).toHaveCount(0);
    await transition(page, "notifications", "a10-data");
    await expect(unread).toHaveCount(0);
    await page.reload();
    await expect(unread).toHaveCount(2);
    await button(page, "Đánh dấu đã đọc").tap();
    await expect(unread).toHaveCount(0);
    await transition(page, "home", "a03-data");
    await expect(dot).toHaveCount(0);
  });

  test("meal history loads the first photo once, including on short displays", async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize().width, height: 664 });
    await open(page);
    await transition(page, "meals", "a07-data");
    const cards = phone(page).locator("a.ht-meal");
    await cards.first().tap();
    await at(page, "a08-photo-loading");
    await expect(phone(page).getByRole("status")).toHaveText("Đang tải ảnh…");
    await at(page, "a08-waiting");
    await expect(phone(page).locator(".kv")).toContainText("Ăn ở quán");
    await page.goBack();
    await at(page, "a07-data");
    await cards.last().tap();
    await at(page, "a08-reviewed");
    await expect(phone(page).locator(".cmt-text")).toHaveText("Tốt, giữ lượng cơm như hôm nay.");
    await transition(page, "detail-back", "a07-data");
    await cards.nth(2).tap();
    await at(page, "a08-reviewed");
    await expect(phone(page).locator("h1")).toHaveText("Bữa tối");
    await expect(phone(page).locator(".shot img").first()).toHaveAttribute("src", /bun-bo.svg$/);
  });

  test("offline tabs share the cached inbox and resolve each meal", async ({ page }) => {
    await open(page);
    await configure(page, "Mạng", "Mất mạng");
    const lunch = phone(page).locator(".ht-meal").filter({ hasText: "Bữa trưa · 12:30" });
    await expect(lunch.locator(".ht-chip")).toHaveText("Đã gửi");
    await transition(page, "meals", "a07-offline");
    await expect(lunch.locator(".ht-chip")).toHaveText("Đã gửi");
    await expect(lunch).not.toContainText("Chờ mạng");
    await expect(phone(page).getByRole("img", { name: "Ảnh chưa tải về máy" })).toBeVisible();
    await transition(page, "notifications", "a17-offline");
    await phone(page).getByRole("link", { name: /bữa tối/ }).tap();
    await at(page, "a08-reviewed");
    await expect(phone(page).locator(".cmt-text")).toContainText("Phần thịt vừa đủ.");
    await transition(page, "detail-back", "a17-offline");
    await configure(page, "Mạng", "Có mạng");
    await at(page, "a10-data");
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
