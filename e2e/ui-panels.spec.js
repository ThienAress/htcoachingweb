import { expect, test } from "@playwright/test";
import { agreeToAi } from "./fixtures/aiConsent";
import { expectNoOverflow, expectPanel } from "./fixtures/overflow";
import { resizePage, VIEWPORTS } from "./fixtures/viewports";

const longName = "Nguyễn Hoàng Minh Anh Phương Thảo Trần Quốc Bảo";
const desktop = VIEWPORTS.filter(({ width }) => width >= 1024);

test.use({ hasTouch: true, reducedMotion: "reduce", viewport: VIEWPORTS[0] });

// WebKit can spend several seconds per viewport on real taps. Only extend the
// total budget for multi-viewport sequences, keeping each assertion's timeout.
const allowRepeatedTaps = (browserName, timeout = 60_000) => {
  if (browserName === "webkit") test.setTimeout(timeout);
};

const asRole = async (page, role) => {
  await page.route("**/api/**", (route) => route.fallback({
    headers: { ...route.request().headers(), "x-e2e-role": role },
  }));
};

const openHome = async (page) => {
  await asRole(page, "user");
  await page.route("**/api/users/me", async (route) => {
    const response = await route.fetch({ headers: { ...route.request().headers(), "x-e2e-role": "user" } });
    await route.fulfill({ response, json: { ...await response.json(), name: longName } });
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Thông báo, 1 chưa đọc/ })).toBeVisible();
};

test("a full notification list still leaves the preferences reachable", async ({ page }) => {
  await page.route(/\/api\/notifications(?:\?|$)/, async (route) => {
    const response = await route.fetch({ headers: { ...route.request().headers(), "x-e2e-role": "user" } });
    const json = await response.json();
    json.data.items = Array.from({ length: 8 }, (_, index) => ({
      ...json.data.items[0], _id: "notification-" + index,
    }));
    await route.fulfill({ response, json });
  });
  await openHome(page);
  await page.getByRole("button", { name: /Thông báo, 1 chưa đọc/ }).tap();
  const panel = page.getByRole("dialog", { name: "Thông báo và tùy chọn" });
  await expect(panel.getByRole("listitem")).toHaveCount(8);
  await expectPanel(panel, "full inbox");
  const preferences = panel.getByText("Tùy chọn trong ứng dụng", { exact: true });
  await preferences.scrollIntoViewIfNeeded();
  await expect(preferences).toBeInViewport({ ratio: 1 });
  await preferences.tap({ trial: true });
});

test("mobile menu keeps all account actions reachable", async ({ page, browserName }) => {
  allowRepeatedTaps(browserName);
  await openHome(page);
  for (const viewport of VIEWPORTS.filter(({ width }) => width < 1024)) {
    await resizePage(page, viewport);
    await page.getByRole("button", { name: "Mở menu", exact: true }).tap();
    const drawer = page.locator("#mobile-menu-drawer");
    await expect(drawer).toHaveAttribute("aria-hidden", "false");
    await expectPanel(drawer, "mobile menu " + viewport.width, { margin: 0 });
    const edges = await drawer.evaluate((menu) => {
      const { left, right } = menu.getBoundingClientRect();
      return { left, right };
    });
    expect(edges).toEqual({ left: 0, right: viewport.width });
    const logout = drawer.getByRole("button", { name: "Đăng xuất" });
    await logout.scrollIntoViewIfNeeded();
    await expect(logout).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: "Đóng menu", exact: true }).tap();
  }
});

test("long account name leaves a single row of distinct navigation targets", async ({ page }) => {
  await openHome(page);
  const nav = page.getByRole("navigation", { name: "Menu chính" });
  for (const viewport of desktop) {
    await resizePage(page, viewport);
    await expect(page.getByRole("button", { name: "Mở menu tài khoản: " + longName })).toBeVisible();
    await expect(nav).toBeVisible();
    await expectNoOverflow(page, "Header " + viewport.width);
    const header = await nav.evaluate((menu) => {
      const bar = menu.parentElement;
      const boxes = [...bar.children].map((child) => child.getBoundingClientRect()).filter((box) => box.width);
      const links = [...menu.querySelectorAll(":scope > ul > li > :is(a,button)")];
      const wrapped = links.filter((link) => {
        const lineHeight = parseFloat(getComputedStyle(link).lineHeight);
        return link.getBoundingClientRect().height > lineHeight + 1;
      });
      const row = links.map((link) => link.getBoundingClientRect());
      const separate = (items) => items.every((rect, i) =>
        !i || (rect.left >= items[i - 1].right - 1 && rect.top < items[i - 1].bottom),
      );
      return {
        count: links.length,
        wrapped: wrapped.map((link) => link.textContent),
        separate: separate(boxes) && separate(row),
        inMenu: row[0].left >= boxes[1].left - 1 && row.at(-1).right <= boxes[1].right + 1,
      };
    });
    expect(header).toEqual({ count: 7, wrapped: [], separate: true, inMenu: true });
  }
});

test("a wider system font shortens the account name before it squeezes the header", async ({ page }) => {
  await openHome(page);
  // Linux and some tablets draw the same Poppins text a few pixels wider.
  await page.addStyleTag({ content: "header nav :is(a, button) { letter-spacing: 0.35px }" });
  const trigger = page.getByRole("button", { name: "Mở menu tài khoản: " + longName });
  for (const viewport of desktop) {
    await resizePage(page, viewport);
    const { avatar, gap } = await trigger.evaluate((button) => {
      const { width, height } = button.querySelector("img").getBoundingClientRect();
      return { avatar: width - height, gap: document.documentElement.clientWidth - button.getBoundingClientRect().right };
    });
    expect(avatar, "avatar " + viewport.width).toBe(0);
    expect(gap, "edge gap " + viewport.width).toBeGreaterThanOrEqual(8);
  }
});

test("desktop account menu stays inside the viewport", async ({ page }) => {
  await openHome(page);
  const trigger = page.getByRole("button", { name: "Mở menu tài khoản: " + longName });
  for (const viewport of desktop) {
    await resizePage(page, viewport);
    await trigger.tap();
    await expectPanel(page.getByTestId("account-dropdown-menu"), "account " + viewport.width);
    await trigger.tap();
  }
});

// WebKit skips links in its default Tab order. Keep testing buttons and Escape there.
const expectTabTarget = async (page, browserName, target) => {
  await expect(target).toBeVisible();
  if (browserName === "webkit" && await target.evaluate((node) => node.matches("a[href]"))) return;
  await page.keyboard.press("Tab");
  await expect(target).toBeFocused();
};

test("services and tools menus open by touch and keyboard", async ({ page, browserName }) => {
  allowRepeatedTaps(browserName);
  await openHome(page);
  const nav = page.getByRole("navigation", { name: "Menu chính" });
  for (const viewport of desktop) {
    await resizePage(page, viewport);
    for (const [name, item] of [["Dịch vụ", "Gói tập"], ["Công cụ", "Hệ thống bài tập"]]) {
      const button = nav.getByRole("button", { name, exact: true });
      const first = nav.getByText(item, { exact: true });
      await button.tap();
      await expect(first).toBeVisible();
      await expectPanel(button.locator("+ div"), name + " " + viewport.width);
      await page.keyboard.press("Escape");
      await expect(first).toBeHidden();
      await button.press("Enter");
      await expectTabTarget(page, browserName, first);
      await page.keyboard.press("Escape");
      await expect(first).toBeHidden();
      await expect(button).toBeFocused();
    }
  }
});

for (const [path, label] of [["/", "Dịch vụ"], ["/blog/", "Tập Luyện"]]) {
  test(label + " closes on mouse leave even after clicking", async ({ page }) => {
    await resizePage(page, desktop.at(-1));
    await page.goto(path);
    const trigger = page.getByRole("button", { name: label, exact: true });
    for (const click of [false, true]) {
      await trigger.hover();
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      if (click) {
        await trigger.click();
        await expect(trigger).toHaveAttribute("aria-expanded", "true");
      }
      await page.mouse.move(700, 800);
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
    }
  });
}

// Move through the actual gap to the top-layer panel before leaving the group.
const crossGap = async (page, trigger, panel) => {
  // A tap can leave WebKit's emulated pointer over the trigger after Escape.
  await page.mouse.move(1, 1);
  await trigger.hover();
  await expect(panel).toBeVisible();
  const button = await trigger.boundingBox();
  const bounds = await panel.boundingBox();
  const below = bounds.y > button.y;
  const from = below ? button.y + button.height : button.y;
  const to = below ? bounds.y : bounds.y + bounds.height;
  const x = button.x + button.width / 2;
  await page.mouse.move(x, (from + to) / 2);
  await page.mouse.move(x, to + (below ? 6 : -6));
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  // Keep moving inside the panel while the browser updates :hover after pointerover.
  await expect.poll(async () => {
    await page.mouse.move(x, bounds.y + bounds.height / 2);
    return panel.evaluate((element) => element.matches(":hover"));
  }, { timeout: 5000 }).toBe(true);
  await page.mouse.move(1, 1);
  await expect(panel).toBeHidden();
};

test("story hero position agrees across the slider, preview and saved story", async ({ page }) => {
  await asRole(page, "admin");
  await resizePage(page, desktop.at(-1));
  const story = {
    _id: "story-test", name: "Học viên thử", slug: "hoc-vien-thu", goal: "Thể lực",
    startWeight: "65", packageName: "Cá nhân", heroPosition: 50,
    heroImage: "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=",
  };
  await page.route("**/api/customer-stories/admin?*", (route) =>
    route.fulfill({ json: { success: true, data: [story], total: 1 } }));
  await page.route("**/api/customer-stories/admin/" + story._id, (route) =>
    route.fulfill({ json: { success: true, data: { ...story, ...route.request().postDataJSON() } } }));
  await page.goto("/admin/customer-stories");
  await page.getByRole("row").filter({ hasText: story.name }).getByTitle("Sửa").click();
  const slider = page.getByRole("slider", { name: "Vị trí ảnh nền" });
  await expect(slider).toHaveAttribute("aria-valuemin", "1");
  await slider.press("Home");
  await expect(slider).toHaveAttribute("aria-valuenow", "1");
  await slider.press("ArrowDown");
  await expect(slider).toHaveAttribute("aria-valuenow", "1");
  await slider.press("End");
  await expect(slider).toHaveAttribute("aria-valuenow", "100");
  await slider.hover();
  const { x, y, width, height } = await slider.boundingBox();
  await page.mouse.down();
  await page.mouse.move(x + width / 2, y - height);
  await page.mouse.up();
  await expect(slider).toHaveAttribute("aria-valuenow", "1");
  await slider.press("End");
  const finger = { identifier: 1, clientX: x + width / 2, clientY: y + height / 2 };
  await slider.dispatchEvent("touchstart", { touches: [finger] });
  await slider.dispatchEvent("touchmove", { touches: [{ ...finger, clientY: y - height }] });
  await slider.dispatchEvent("touchend", { touches: [] });
  await expect(slider).toHaveAttribute("aria-valuenow", "1");
  await expect(slider.getByText("1%", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Xem Trước/ }).click();
  await expect(page.locator("form").getByRole("img", { name: story.name }).first())
    .toHaveCSS("object-position", "50% 1%");
  const saved = page.waitForRequest((request) =>
    request.method() === "PATCH" && request.url().endsWith("/customer-stories/admin/" + story._id));
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  expect((await saved).postDataJSON().heroPosition).toBe(1);
});

test("floating contact channels fit above their trigger", async ({ page, browserName }) => {
  allowRepeatedTaps(browserName);
  await page.goto("/");
  const messenger = page.getByRole("link", { name: "Messenger", exact: true });
  for (const viewport of VIEWPORTS) {
    await resizePage(page, viewport);
    await page.getByRole("button", { name: "Mở liên hệ nhanh" }).tap();
    await expectPanel(messenger.locator("../.."), "ChatIcons " + viewport.width);
    await page.getByRole("button", { name: "Đóng liên hệ" }).tap();
  }
});

const openChat = async (page) => {
  await agreeToAi(page);
  await asRole(page, "user");
  const sources = ["a", "b", "c"].map((key) => ({ title: "Bài " + key, uri: "https://" + key + ".example/research" }));
  await page.route("**/api/ai/history", (route) => route.fulfill({
    json: { success: true, data: {
      conversationId: "viewport-chat",
      messages: [
        { _id: "question", role: "user", content: "Cho tôi nguồn tham khảo." },
        {
          _id: "answer", role: "assistant",
          content: "Tài liệu tham khảo. " + sources.map(({ title, uri }) => `[${title}](<${uri}>)`).join(" "),
          uiCard: { cardType: "webSources", data: { sources } },
        },
      ],
    } },
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "Mở HT Assistant" }).tap();
  const dialog = page.getByRole("dialog", { name: "HT Assistant" });
  // Let the panel finish its initial autofocus before interacting with its controls.
  await expect(dialog.getByRole("textbox", { name: "Nhập câu hỏi cho HT Assistant" })).toBeFocused();
  return dialog;
};

test("chat question actions are discoverable on touch screens", async ({ page }) => {
  const dialog = await openChat(page);
  const copy = dialog.getByTitle("Sao chép câu hỏi");
  await expect(copy).toBeVisible();
  await expect(copy.locator("..")).toHaveCSS("opacity", "1");
  await copy.focus();
  await expect(copy).toBeFocused();
});

test("chat credit details fit beside the chat controls", async ({ page }) => {
  const dialog = await openChat(page);
  const credit = dialog.getByRole("dialog", { name: "Chi tiết credit AI" });
  for (const viewport of VIEWPORTS) {
    await resizePage(page, viewport);
    await dialog.getByRole("button", { name: /Xem chi tiết credit/ }).tap();
    await expectPanel(credit, "credit " + viewport.width);
    await page.keyboard.press("Escape");
    await expect(credit).toBeHidden();
  }
});

test("grouped chat citations can be opened and read by touch and keyboard", async ({ page, browserName }) => {
  allowRepeatedTaps(browserName);
  const dialog = await openChat(page);
  const button = dialog.getByRole("button", { name: "Xem 3 nguồn" });
  const list = page.getByRole("list").filter({ has: page.getByRole("link", { name: /Bài a/ }) });
  for (const viewport of VIEWPORTS) {
    await resizePage(page, viewport);
    await button.tap();
    await expectPanel(list, "citations " + viewport.width);
    await expect(list.getByRole("link")).toHaveCount(3);
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    await button.press("Enter");
    await expectTabTarget(page, browserName, list.getByRole("link").first());
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    if (viewport.width === 1180) await crossGap(page, button, list);
  }
});

test("Blog subcategories are reachable at both ends of the category strip", async ({ page, browserName }) => {
  allowRepeatedTaps(browserName, 120_000);
  await page.goto("/blog/");
  for (const viewport of VIEWPORTS) {
    await resizePage(page, viewport);
    for (const [category, item] of [
      ["Tập Luyện", "Kỹ thuật & Form tập"],
      ["Công Cụ & Tính Toán", "Hướng dẫn TDEE Calculator"],
    ]) {
      const trigger = page.getByRole("button", { name: category, exact: true });
      await trigger.tap();
      const first = page.getByRole("button", { name: item, exact: true });
      await expect(first).toBeVisible();
      await expectPanel(first.locator("../.."), category + " " + viewport.width);
      await page.keyboard.press("Escape");
      await expect(first).toBeHidden();
      await trigger.press("Enter");
      await page.keyboard.press("Tab");
      await expect(first).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    }
    await expectNoOverflow(page, "Blog " + viewport.width);
  }
});

test("trainer icons and F1 rule help work without a mouse on a landscape tablet", async ({ page }) => {
  await asRole(page, "admin");
  await resizePage(page, VIEWPORTS.find(({ width }) => width === 1180));
  await page.goto("/trainer/workout-plans");
  await page.getByRole("button", { name: "Tạo giáo án", exact: true }).tap();
  const icons = page.getByRole("button", { name: "Chọn biểu tượng WARM UP" });
  await crossGap(page, icons, icons.locator("+ div"));
  await icons.tap();
  const icon = page.getByRole("button", { name: "⚡", exact: true });
  await icon.tap();
  await expect(icons).toHaveText("⚡");
  await icons.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "🔥", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(icons).toBeFocused();

  await page.goto("/admin/f1-ai-rules");
  await page.getByRole("button", { name: "Thêm quy tắc mới" }).tap();
  const help = page.getByRole("button", { name: "Ví dụ điều kiện kích hoạt" });
  const example = page.getByText(/flags\.lifestyleFlags/);
  await crossGap(page, help, example);
  await help.tap();
  await expectPanel(example, "F1 conditions");
  await page.keyboard.press("Escape");
  await expect(help).toBeFocused();
  await help.press("Enter");
  await expect(example).toBeVisible();
});

for (const modal of [false, true]) {
  test("option list in " + (modal ? "schedule modal" : "contact form"), async ({ page, browserName }) => {
    allowRepeatedTaps(browserName);
    if (modal) await asRole(page, "admin");
    await page.goto(modal ? "/trainer/schedule" : "/");
    if (modal) await page.getByRole("button", { name: /Tạo lịch mới/ }).click();
    const form = modal ? page.locator("form").filter({ has: page.getByRole("button", { name: "Tạo lịch", exact: true }) })
      : page.locator("#contact");
    const select = modal ? form.getByRole("combobox").last()
      : form.getByRole("combobox", { name: "Gói tập quan tâm" });
    for (const viewport of VIEWPORTS) {
      await resizePage(page, viewport);
      await select.tap();
      const list = page.getByRole("listbox");
      await expectPanel(list, "select " + viewport.width);
      await list.getByRole("option").nth(1).click();
      await expect(list).toBeHidden();
      if (modal && viewport.width === 1180) {
        const submit = form.getByRole("button", { name: "Tạo lịch", exact: true });
        await expectPanel(form.locator(".."), "schedule modal");
        await submit.scrollIntoViewIfNeeded();
        await expect(submit).toBeInViewport({ ratio: 1 });
        await submit.click({ trial: true });
      }
    }
  });
}
