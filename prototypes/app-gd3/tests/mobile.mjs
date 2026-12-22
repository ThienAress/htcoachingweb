import { expect } from "@playwright/test";

const phone = page => page.locator(".stage .phone");
const action = (page, key) => phone(page).locator(`[data-action="${key}"]`);
const button = (page, name) => page.getByRole("button", { name, exact: true });

async function at(page, route) {
  const hash = route + (page.viewportSize().width === 360 ? "--android" : "") + "--panel";
  await expect(page, `Navigation should reach #${hash}`).toHaveURL(new RegExp("#" + hash + "$"));
  await expect(phone(page), `The phone should render #${hash} after navigation`).toHaveAttribute("data-route", hash);
}

async function open(page, route = "a03-data") {
  const platform = page.viewportSize().width === 360 ? "--android" : "";
  await page.goto("/#" + route + platform + "--panel");
  await at(page, route);
}

async function configure(page, field, value) {
  await button(page, "Bảng điều khiển").tap();
  const panel = page.locator("dialog.panel");
  const group = panel.getByRole("group", { name: field, exact: true });
  await group.getByRole("radio", { name: value, exact: true }).check();
  await panel.getByRole("button", { name: "Đóng" }).tap();
  await expect(panel).toBeHidden();
}

async function transition(page, key, route) {
  await action(page, key).tap();
  await at(page, route);
}

export { phone, action, button, at, open, configure, transition };
