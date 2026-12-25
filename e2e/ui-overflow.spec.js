import { expect, test } from "@playwright/test";
import { expectNoOverflow, inspectHorizontalOverflow } from "./fixtures/overflow";
import { resizePage, VIEWPORTS } from "./fixtures/viewports";

const SURFACES = [
  { name: "homepage", path: "/", ready: (page) => page.locator("main h1, section h1").first() },
  { name: "login", path: "/login", ready: (page) => page.getByRole("button", { name: /Google/ }) },
  {
    name: "admin shell", path: "/admin/deposits", role: "admin",
    ready: (page) => page.getByText("HTC-E2E-0001").filter({ visible: true }).first(),
  },
  {
    name: "trainer shell", path: "/trainer", role: "trainer",
    ready: (page) => page.getByText("E2E Client", { exact: true }).filter({ visible: true }).first(),
  },
  {
    name: "customer shell", path: "/dashboard", role: "user",
    ready: (page) => page.getByRole("heading", { name: "Tổng quan hôm nay" }),
  },
  {
    name: "F1 shell", path: "/f1-customers", role: "trainer", trainerAccess: true,
    ready: (page) => page.getByRole("button", { name: "Mở menu F1" }),
  },
];

test.use({ reducedMotion: "reduce", viewport: VIEWPORTS[0] });

test("reports a visible left edge but ignores clipped, decorative and off-canvas content", async ({ page }) => {
  await page.setContent(`
    <style>
      body { margin: 0 }
      .past-left { position: relative; left: -20px; width: 100px }
    </style>
    <button id="past-left" class="past-left">Visible</button>
    <div class="past-left" style="clip: rect(0,0,0,0); position:absolute">Screen reader</div>
    <div aria-hidden="true"><button class="past-left">Hidden</button></div>
    <div style="overflow-x:auto"><div class="past-left" style="width:700px">Scroll</div></div>
    <div style="overflow:hidden"><button class="past-left">Clipped</button></div>
    <div style="transform:translateX(-100%)"><button>Closed menu</button></div>
    <div class="past-left" style="pointer-events:none;height:40px"></div>
  `);
  const report = await inspectHorizontalOverflow(page);
  expect(report.documentWidth).toBe(report.viewportWidth);
  expect(report.culprits).toEqual([{ element: "past-left", left: -20, right: 80 }]);
});

for (const surface of SURFACES) {
  test(`${surface.name} has no document-level horizontal overflow`, async ({ page }) => {
    if (surface.role) {
      await page.route("**/api/**", (route) =>
        route.continue({
          headers: {
            ...route.request().headers(),
            "x-e2e-role": surface.role,
            ...(surface.trainerAccess ? { "x-e2e-trainer-access": "true" } : {}),
          },
        }),
      );
    }
    await page.goto(surface.path);
    await expect(surface.ready(page)).toBeVisible();
    for (const viewport of VIEWPORTS) {
      await resizePage(page, viewport);
      await expectNoOverflow(page, surface.name + " " + viewport.width);
    }
  });
}

for (const role of ["trainer", "user"]) {
  test(role + " sidebar leaves a usable main column with locally scrollable data", async ({ page }) => {
    const trainer = role === "trainer";
    await page.route("**/api/**", (route) => route.continue({
      headers: { ...route.request().headers(), "x-e2e-role": role },
    }));
    await page.goto(trainer ? "/trainer" : "/dashboard/progress");
    if (!trainer) {
      await page.getByRole("button", { name: /Tiến trình cơ thể/ }).click();
      await page.getByText("Xem lịch sử số đo (2)").click();
    }
    const main = page.locator(trainer ? "#trainer-sidebar + div main" : "#customer-dashboard-content");
    const sidebar = page.locator(trainer ? "#trainer-sidebar" : ".customer-dashboard > div > aside");
    const table = main.getByRole("table");
    for (const viewport of [{ width: 768, height: 1024 }, ...VIEWPORTS.filter(({ width }) => width >= 800)]) {
      await resizePage(page, viewport);
      await expect(table).toBeVisible();
      await expectNoOverflow(page, role + " " + viewport.width);
      const content = await main.boundingBox();
      const side = await sidebar.boundingBox();
      if (trainer || viewport.width >= 1024) {
        expect(side.width).toBeGreaterThan(0);
        expect(content.x).toBeGreaterThanOrEqual(side.x + side.width - 1);
      } else {
        expect(side).toBeNull();
      }
      expect(content.width).toBeGreaterThanOrEqual(viewport.width - (side?.width ?? 0) - 96);
      expect(content.x + content.width).toBeLessThanOrEqual(viewport.width + 1);
      const report = await table.evaluate((node) => {
        const frame = node.parentElement;
        const bounds = frame.getBoundingClientRect();
        return {
          left: bounds.left, right: bounds.right,
          overflow: frame.scrollWidth - frame.clientWidth,
          scroll: getComputedStyle(frame).overflowX,
        };
      });
      expect(report.left).toBeGreaterThanOrEqual(content.x - 1);
      expect(report.right).toBeLessThanOrEqual(content.x + content.width + 1);
      if (report.overflow > 1) expect(report.scroll).toMatch(/^(auto|scroll)$/);
    }
  });
}
