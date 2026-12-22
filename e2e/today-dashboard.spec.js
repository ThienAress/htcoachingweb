import { expect, test } from "@playwright/test";
import { expectPanel } from "./fixtures/overflow";
import { resizePage, VIEWPORTS } from "./fixtures/viewports";
import { getMonthWeekPeriod } from "../client/src/utils/vietnamDate.js";

const getVietnamDateKey = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  return values.year + "-" + values.month + "-" + values.day;
};

const getPreviousMonthMidpoint = () => {
  const today = getVietnamDateKey();
  const [year, month] = today.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 2, 15));
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    "15",
  ].join("-");
};

test.describe("Today Dashboard private journey", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/**", (route) =>
      route.continue({
        headers: {
          ...route.request().headers(),
          "x-e2e-role": "user",
        },
      }),
    );
  });

  test("renders the active Today state on a mobile viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/today/" + getVietnamDateKey());

    await expect(page).toHaveURL(
      new RegExp("/dashboard/today/" + getVietnamDateKey() + "$")
    );
    await expect(
      page.getByRole("heading", { name: "Tổng quan hôm nay" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "E2E Strength Session" }),
    ).toBeVisible();
    await expect(
      page.getByText(/Chào buổi (sáng|chiều|tối), E2E Client/),
    ).toHaveText(/Chào buổi (sáng|chiều|tối), E2E Client/);
    await expect(page.getByLabel("Giấc ngủ (giờ)")).toHaveCount(0);
    await expect(
      page.getByRole("navigation", { name: "Điều hướng bảng theo dõi" }),
    ).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/i,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  });

  test("submits wellness and persists it after reload", async ({ page }) => {
    await page.goto(
      "/dashboard/today/" + getVietnamDateKey() + "/journal",
    );
    const sleep = page.getByLabel("Giấc ngủ (giờ)");

    await sleep.fill("7.5");
    await page.getByRole("button", { name: "Gửi nhật ký ngày" }).click();
    await expect(
      page.getByRole("alertdialog", { name: "Còn 5 mục bạn chưa điền" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Vẫn gửi" }).click();
    await expect(
      page.getByText(/Nhật ký đã gửi và đang được khóa/),
    ).toBeVisible();
    await page.reload();

    await expect(page.getByLabel("Giấc ngủ (giờ)")).toHaveValue("7.5");
  });

  test("switches daily modules without losing the selected date", async ({
    page,
  }) => {
    const dateKey = getVietnamDateKey();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard/today/" + dateKey);

    const navigation = page.getByRole("navigation", {
      name: "Điều hướng bảng theo dõi",
    });
    await navigation.getByRole("link", { name: "Dinh dưỡng" }).click();
    await expect(page).toHaveURL(
      new RegExp("/dashboard/today/" + dateKey + "/nutrition$")
    );
    await expect(
      page.getByRole("heading", { name: "Dinh dưỡng hôm nay" }),
    ).toBeVisible();

    await navigation.getByRole("link", { name: "Nhật ký" }).click();
    await expect(page).toHaveURL(
      new RegExp("/dashboard/today/" + dateKey + "/journal$")
    );
    await expect(page.getByLabel("Giấc ngủ (giờ)")).toBeVisible();
  });

  test("separates daily and weekly journal reports", async ({ page }) => {
    const dateKey = getVietnamDateKey();
    await page.goto(`/dashboard/today/${dateKey}/journal`);

    const reportTabs = page.getByRole("navigation", {
      name: "Loại nhật ký báo cáo",
    });
    const dailyTab = reportTabs.getByRole("tab", {
      name: /Nhật ký báo cáo ngày/,
    });
    const weeklyTab = reportTabs.getByRole("tab", {
      name: /Nhật ký báo cáo tuần/,
    });

    await expect(dailyTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByLabel("Giấc ngủ (giờ)")).toBeVisible();
    await weeklyTab.click();

    await expect(weeklyTab).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("heading", { name: "Kết quả tuần" }),
    ).toBeVisible();
    await page.getByRole("combobox", { name: "Tháng", exact: true }).click();
    await expect(page.getByRole("listbox").getByRole("option")).toHaveCount(4);
    await page.keyboard.press("Escape");
    await expect(page.getByText(/^Tuần \d+:/)).toHaveCount(0);
    await expect(page.getByLabel("Giấc ngủ (giờ)")).toHaveCount(0);

    await dailyTab.click();
    await expect(page.getByLabel("Giấc ngủ (giờ)")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Kết quả tuần" }),
    ).toHaveCount(0);
  });

  test("opens the weekly period that contains the deep-link date", async ({
    page,
  }) => {
    const dateKey = getPreviousMonthMidpoint();
    const period = getMonthWeekPeriod(dateKey);
    const monthLabel = `Tháng ${Number(dateKey.slice(5, 7))}/${dateKey.slice(0, 4)}`;

    await page.goto(`/dashboard/today/${dateKey}/journal#weekly-report`);

    await expect(
      page.getByRole("tab", { name: /Nhật ký báo cáo tuần/ }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("combobox", { name: "Tháng", exact: true }),
    ).toContainText(monthLabel);
    const weekSelect = page.getByRole("combobox", {
      name: `Tuần báo cáo trong ${monthLabel}`,
    });
    await expect(weekSelect).toContainText(`Tuần ${period.index}`);
    await expect(weekSelect).toContainText(
      `${Number(period.rangeStartDateKey.slice(-2))}/${Number(period.rangeStartDateKey.slice(5, 7))}–${Number(period.endDateKey.slice(-2))}/${Number(period.endDateKey.slice(5, 7))}`,
    );
  });

  test("keeps the desktop sidebar visible while opening training", async ({
    page,
  }) => {
    const dateKey = getVietnamDateKey();
    await page.goto("/dashboard/today/" + dateKey);

    const navigation = page.getByRole("navigation", {
      name: "Điều hướng bảng theo dõi",
    });
    await expect(navigation).toBeVisible();
    await navigation.getByRole("link", { name: "Tập luyện" }).click();

    await expect(page).toHaveURL(
      new RegExp("/dashboard/today/" + dateKey + "/training$"),
    );
    await expect(
      page.getByRole("heading", { name: "Lịch & bài tập", level: 1 }),
    ).toBeVisible();
    await expect(navigation).toBeVisible();
  });

  test("shows compact navigation only while the desktop sidebar is collapsed", async ({
    page,
  }) => {
    const dateKey = getVietnamDateKey();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/dashboard/today/" + dateKey);

    const compactNavigation = page.getByRole("navigation", {
      name: "Điều hướng nhanh bảng theo dõi",
    });
    await expect(compactNavigation).toHaveCount(0);

    await page.getByRole("button", { name: "Thu sidebar" }).click();
    await expect(compactNavigation).toBeVisible();
    await compactNavigation.getByRole("link", { name: "Dinh dưỡng" }).click();
    await expect(page).toHaveURL(
      new RegExp("/dashboard/today/" + dateKey + "/nutrition$"),
    );

    await page.getByRole("button", { name: "Mở sidebar" }).click();
    await expect(compactNavigation).toHaveCount(0);
    await expect(
      page.getByRole("navigation", { name: "Điều hướng bảng theo dõi" }),
    ).toBeVisible();
  });

  test("keeps only the Customer Dashboard entry in the account menu", async ({
    page,
  }) => {
    await page.goto("/tdee-calculator");
    await page.getByRole("button", { name: "Mở menu tài khoản" }).click();

    const menu = page.getByTestId("account-dropdown-menu");
    await expect(
      menu.getByRole("button", { name: "Dashboard học viên" }),
    ).toBeVisible();
    for (const oldLabel of [
      "Lịch sử checkin",
      "Đăng ký giờ tập",
      "Giáo án tập luyện",
      "Giáo án online",
      "Gợi ý meal plan",
      "Hệ thống bài tập",
    ]) {
      await expect(
        menu.getByRole("button", { name: oldLabel, exact: true }),
      ).toHaveCount(0);
    }
  });

  test("opens every legacy customer tool from its Dashboard module", async ({
    page,
  }) => {
    const dateKey = getVietnamDateKey();
    await page.goto("/dashboard/today/" + dateKey + "/training");

    for (const [name, path] of [
      ["Đăng ký giờ tập", "/book-training"],
      ["Mở giáo án trực tuyến", "/online-coaching"],
      ["Xem giáo án tập luyện", "/workout-plans"],
      ["Xem lịch sử điểm danh", "/my-history"],
      ["Hệ thống bài tập", "/exercises/"],
    ]) {
      await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute(
        "href",
        path,
      );
    }

    await page.goto("/dashboard/today/" + dateKey + "/nutrition");
    await expect(
      page.getByRole("link", { name: "Tính TDEE và tạo thực đơn" }),
    ).toHaveAttribute("href", "/tdee-calculator/");
  });

  test("opens the structured extra-meal form without legacy mode switches", async ({
    page,
  }) => {
    const dateKey = getVietnamDateKey();
    await page.goto(`/dashboard/today/${dateKey}/nutrition`);

    await expect(
      page.getByRole("heading", { name: "Ghi bữa ăn phát sinh" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Thêm bữa ăn" }).click();
    await expect(page.getByLabel("Bữa ăn")).toBeVisible();
    await expect(page.getByLabel("Đồ ăn")).toBeVisible();
    await expect(page.getByRole("button", { name: "Lưu", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Hủy", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Mô tả" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Công thức" })).toHaveCount(0);
  });

  test("keeps the customer light theme on legacy training tools", async ({
    page,
  }) => {
    for (const [path, surfaceSelector] of [
      ["/workout-plans", '[class~="bg-gray-800/50"]'],
      ["/my-history", '[class~="bg-gray-900/60"]'],
      ["/exercises", '[data-exercise-library="true"] article'],
    ]) {
      await page.goto(path);
      const themeBoundary = page.locator(
        '.customer-tool-surface[data-theme="light"]',
      );
      await expect(themeBoundary).toBeVisible();
      const visualSurface = themeBoundary.locator(surfaceSelector).first();
      await expect(visualSurface).toBeVisible();
      const backgroundChannels = await visualSurface.evaluate((element) => {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        context.fillStyle = getComputedStyle(element).backgroundColor;
        context.fillRect(0, 0, 1, 1);
        return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3));
      });
      expect(
        backgroundChannels.reduce((sum, value) => sum + value, 0),
      ).toBeGreaterThan(500);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
  });

  test("shows a saved meal plan in a fresh browser context", async ({
    browser,
  }) => {
    const firstContext = await browser.newContext();
    const secondContext = await browser.newContext();
    try {
      const firstPage = await firstContext.newPage();
      await firstPage.route("**/api/**", (route) =>
        route.continue({
          headers: {
            ...route.request().headers(),
            "x-e2e-role": "user",
          },
        }),
      );
      await firstPage.goto("/");
      const saved = await firstPage.evaluate(async () => {
        const response = await fetch(
          "http://127.0.0.1:5100/api/saved-meal-plans",
          {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ requestId: crypto.randomUUID() }),
          },
        );
        return response.status;
      });
      expect(saved).toBe(201);
      await firstContext.close();

      const secondPage = await secondContext.newPage();
      await secondPage.route("**/api/**", (route) =>
        route.continue({
          headers: {
            ...route.request().headers(),
            "x-e2e-role": "user",
          },
        }),
      );
      await secondPage.goto("/mealplan");
      await expect(secondPage.getByText("Thực đơn E2E đã lưu")).toBeVisible();
      await expect(
        secondPage.getByRole("button", {
          name: "Đổi tên Thực đơn E2E đã lưu",
        }),
      ).toBeVisible();
      await expect(
        secondPage.getByRole("button", { name: "Chỉnh sửa thực đơn" }),
      ).toBeVisible();
      await expect(secondPage.getByText(/phiên bản/i)).toHaveCount(0);
    } finally {
      await firstContext.close().catch(() => {});
      await secondContext.close().catch(() => {});
    }
  });

  test("renders Progress and keeps missing metrics explicit", async ({
    page,
  }) => {
    await page.goto("/progress");

    await expect(page).toHaveURL(/\/dashboard\/progress$/);
    await expect(
      page.getByRole("heading", {
        name: "Tiến trình cơ thể và tập luyện",
      }),
    ).toBeVisible();
    await page.getByRole("button", { name: /Mức độ thực hiện/ }).click();
    await expect(page.getByText("50%").first()).toBeVisible();
    await page
      .getByRole("button", { name: "Quay lại danh sách Tiến trình" })
      .click();
    await page.getByRole("button", { name: /Tiến trình cơ thể/ }).click();
    await expect(
      page.getByRole("heading", { name: "Tiến trình cơ thể", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("71,8").first()).toBeVisible();
    await expect(page.getByText(/Thay đổi −0,7 kg/).first()).toBeVisible();
    await expect(page.getByText("81").first()).toBeVisible();
    await expect(page.getByText(/Thay đổi −1,5 cm/).first()).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Dòng thời gian hoạt động" }),
    ).toHaveCount(0);
    await page.getByText("Xem lịch sử số đo (2)").click();
    await expect(page.getByRole("cell", { name: "72,5 kg" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "82,5 cm" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      /noindex/i,
    );
  });

  for (const path of ["/notifications", "/dashboard/today"]) {
    test(`keeps the notification popover inside the viewport on ${path}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize(VIEWPORTS[0]);
      await page.goto(path);
      if (path === "/dashboard/today") {
        await expect(page.getByRole("heading", { name: "Tổng quan hôm nay" })).toBeVisible();
      }
      // The mock inbox has just one item. Provide scroll room even on a tall tablet.
      await page.addStyleTag({ content: "body { min-height: calc(100vh + 400px) }" });
      const trigger = page.getByRole("button", { name: /Thông báo, 1 chưa đọc/ });
      const panel = page.getByRole("dialog", { name: "Thông báo và tùy chọn" });
      for (const viewport of VIEWPORTS) {
        const { width } = viewport;
        await resizePage(page, viewport);
        for (const offset of [0, 180]) {
          await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), offset);
          await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 5000 }).toBe(offset);
          await trigger.click();
          await expect(panel).toBeVisible();
          const { left, right } = await panel.evaluate((element) => {
            const bounds = element.getBoundingClientRect();
            return { left: bounds.left, right: bounds.right };
          });
          expect.soft(left, `left at ${width}px`).toBeGreaterThanOrEqual(8);
          expect.soft(right, `right at ${width}px`).toBeLessThanOrEqual(width - 8);
          if (width >= 640) {
            const triggerRight = await trigger.evaluate((button) => button.getBoundingClientRect().right);
            expect(Math.abs(right - triggerRight)).toBeLessThan(1);
          }
          await expectPanel(panel, path + " " + width + " scroll " + offset);
          await page.keyboard.press("Escape");
          await expect(panel).toBeHidden();
        }
      }
    });
  }

  test("opens the notification popover with keyboard-safe dismissal", async ({
    page,
  }) => {
    await page.goto("/notifications");
    const trigger = page.getByRole("button", {
      name: /Thông báo, 1 chưa đọc/,
    });

    await trigger.click();
    await expect(
      page.getByRole("dialog", { name: "Thông báo và tùy chọn" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("dialog", { name: "Thông báo và tùy chọn" }),
    ).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("uses the server deepLink from the notification inbox", async ({
    page,
  }) => {
    await page.goto("/notifications");
    await page
      .getByRole("button", { name: /HLV đã review Weekly Check-in/ })
      .click();

    await expect(page).toHaveURL(/\/dashboard\/progress$/);
  });
});
