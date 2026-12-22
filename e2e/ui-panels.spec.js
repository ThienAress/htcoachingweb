import { expect, test } from "@playwright/test";
import { expectNoOverflow, expectPanel } from "./fixtures/overflow";
import { resizePage, VIEWPORTS } from "./fixtures/viewports";

const longName = "Nguyễn Hoàng Minh Anh Phương Thảo Trần Quốc Bảo";
const desktop = VIEWPORTS.filter(({ width }) => width >= 1024);

test.use({ hasTouch: true, reducedMotion: "reduce", viewport: VIEWPORTS[0] });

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

test("mobile menu keeps all account actions reachable", async ({ page }) => {
  await openHome(page);
  for (const viewport of VIEWPORTS.filter(({ width }) => width < 1024)) {
    await resizePage(page, viewport);
    await page.getByRole("button", { name: "Mở menu", exact: true }).tap();
    const drawer = page.locator("#mobile-menu-drawer");
    await expect(drawer).toHaveAttribute("aria-hidden", "false");
    await expectPanel(drawer, "mobile menu " + viewport.width);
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

test("services and tools menus open by touch and keyboard", async ({ page }) => {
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
      await page.keyboard.press("Tab");
      await expect(first).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(button).toBeFocused();
    }
  }
});

test("floating contact channels fit above their trigger", async ({ page }) => {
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
  return page.getByRole("dialog", { name: "HT Assistant" });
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

test("grouped chat citations can be opened and read by touch and keyboard", async ({ page }) => {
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
    await page.keyboard.press("Tab");
    await expect(list.getByRole("link").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
  }
});

test("Blog subcategories are reachable at both ends of the category strip", async ({ page }) => {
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
  await help.tap();
  const example = page.getByText(/flags\.lifestyleFlags/);
  await expectPanel(example, "F1 conditions");
  await page.keyboard.press("Escape");
  await expect(help).toBeFocused();
  await help.press("Enter");
  await expect(example).toBeVisible();
});

for (const modal of [false, true]) {
  test("option list in " + (modal ? "schedule modal" : "contact form"), async ({ page }) => {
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
