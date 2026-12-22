import { test, expect } from "@playwright/test";

const selectOrder = async (page) => {
  await page.goto("/checkin");
  await page.getByText("Chọn khách hàng", { exact: true }).click();
  await page.getByText("E2E Client", { exact: true }).click();
  await page.getByRole("combobox").first().click();
  await page.getByRole("listbox").getByRole("option", { name: /PT 10/ }).click();
};

test.describe("trainer check-in journey", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/**", (route) =>
      route.continue({
        headers: { ...route.request().headers(), "x-e2e-role": "trainer" },
      }),
    );
  });

  test("selects an owned order and submits one check-in request", async ({ page }) => {
    let createCalls = 0;
    await page.route("**/api/check-ins", async (route) => {
      if (route.request().method() === "POST") createCalls += 1;
      await route.fallback();
    });

    await selectOrder(page);
    await expect(page.getByText("SĐT: 0901234567", { exact: true })).toBeVisible();
    await expect(page.getByText("Ngày đăng ký: 18/6/2026", { exact: true })).toBeVisible();
    await page.locator('input[type="datetime-local"]').fill("2026-07-19T09:00");
    await page.getByText("Chọn nhóm cơ", { exact: true }).click();
    await page.getByText("Ngực", { exact: true }).click();
    await page.getByText("1 nhóm đã chọn", { exact: true }).click();
    await page.getByRole("button", { name: /Checkin buổi tập/i }).click();

    await expect.poll(() => createCalls).toBe(1);
  });

  for (const createdAt of [undefined, null, "bad-date", "2026-02-30T00:00:00Z"]) {
    test(`shows a fallback for registration date ${createdAt}`, async ({ page }) => {
      await page.route("**/api/orders/checkin-options*", (route) =>
        route.fulfill({
          json: {
            success: true,
            data: [{
              _id: "legacy-order", name: "E2E Client", email: "client.e2e@example.test",
              package: "PT 10", sessions: 8, totalSessions: 10, createdAt,
            }],
          },
        }),
      );
      await selectOrder(page);
      await expect(page.getByText(/^Ngày đăng ký:/)).toHaveText("Ngày đăng ký: Chưa có");
      await expect(page.getByText("Invalid Date")).toHaveCount(0);
    });
  }
});
