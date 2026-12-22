import { expect } from "@playwright/test";

// Inspect the part actually painted outside the page, not the unconstrained
// boxes inside a carousel, a clipped illustration or a closed drawer.
export const inspectHorizontalOverflow = (page) =>
  page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth;
    const documentWidth = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
    const culprits = [];

    for (const element of document.querySelectorAll("body *")) {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height || (rect.left >= -1 && rect.right <= viewportWidth + 1)) continue;
      if (element.closest('[aria-hidden="true"], [inert], [hidden]')) continue;

      let { left, right } = rect;
      for (let node = element; node && node !== document.body; node = node.parentElement) {
        const style = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        const visuallyHidden = style.visibility !== "visible" || style.opacity === "0" ||
          style.clip !== "auto" || style.clipPath === "inset(50%)";
        const decoration = style.pointerEvents === "none" && !node.textContent.trim();
        const offCanvas = (style.transform !== "none" || style.translate !== "none") &&
          (box.right <= 0 || box.left >= viewportWidth);
        if (visuallyHidden || decoration || offCanvas) {
          right = left;
          break;
        }
        if (node !== element && style.overflowX !== "visible") {
          left = Math.max(left, box.left);
          right = Math.min(right, box.right);
        }
      }
      if (right > left && (left < -1 || right > viewportWidth + 1)) {
        culprits.push({
          element: element.id || element.getAttribute("data-testid") ||
            [element.localName, ...[...element.classList].slice(0, 2)].join("."),
          left: Math.round(left),
          right: Math.round(right),
        });
      }
    }
    return { viewportWidth, documentWidth, culprits: culprits.slice(0, 8) };
  });

export const expectNoOverflow = async (page, name) => {
  await expect(async () => {
    const report = await inspectHorizontalOverflow(page);
    const message = name + " " + page.url() + " " + JSON.stringify(report);
    expect(report.documentWidth, message).toBeLessThanOrEqual(report.viewportWidth + 1);
    expect(report.culprits, message).toEqual([]);
  }).toPass({ timeout: 5000 });
};

// A fixed popover cannot use document scrolling. Its scrollable body can be
// taller than the viewport, but neither its frame nor its controls may be clipped.
export const expectPanel = async (panel, name, { margin = 8 } = {}) => {
  await expect(panel).toBeVisible();
  await expect.poll(() => panel.evaluate((root, margin) => {
    const frame = root.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const issues = [];
    if (getComputedStyle(root).opacity !== "1") issues.push(["panel not fully open"]);
    if (frame.left < margin || frame.right > width - margin) {
      issues.push(["viewport", frame.left, frame.right, width]);
    }
    let fixed = false;
    for (let node = root; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.position === "fixed" || style.position === "sticky") fixed = true;
      if (node === root || getComputedStyle(root).position === "fixed") continue;
      const clip = node.getBoundingClientRect();
      if (style.overflowX !== "visible" && (frame.left < clip.left - 1 || frame.right > clip.right + 1)) {
        issues.push(["clipped horizontally", node.localName, clip.left, clip.right]);
      }
      if (style.overflowY !== "visible" && (frame.top < clip.top - 1 || frame.bottom > clip.bottom + 1)) {
        issues.push(["clipped vertically", node.localName, clip.top, clip.bottom]);
      }
    }
    const top = fixed ? 0 : -window.scrollY;
    const bottom = fixed ? innerHeight : document.documentElement.scrollHeight - window.scrollY;
    if (frame.top < top - 1 || frame.bottom > bottom + 1) {
      issues.push(["unreachable", frame.top, frame.bottom, top, bottom]);
    }

    const isCollapsed = (element) => {
      const details = element.closest("details:not([open])");
      return details && !details.querySelector(":scope > summary")?.contains(element);
    };
    const check = (rect, parent, label) => {
      if (!rect.width || !rect.height) return;
      // A full-width drawer still needs a safe inset for its text and actions.
      if (rect.left < Math.max(8, frame.left - 1) || rect.right > Math.min(width - 8, frame.right + 1)) {
        issues.push(["outside panel", label, rect.left, rect.right]);
      }
      for (let node = parent; node && root.contains(node); node = node.parentElement) {
        const style = getComputedStyle(node);
        const bounds = node.getBoundingClientRect();
        if (style.overflowX !== "visible" && (rect.left < bounds.left - 1 || rect.right > bounds.right + 1)) {
          issues.push(["cut horizontally", label]);
        }
        if (style.overflowY === "auto" || style.overflowY === "scroll") break;
        if ((node === root || style.overflowY !== "visible") &&
            (rect.top < bounds.top - 1 || rect.bottom > bounds.bottom + 1)) {
          issues.push(["cut vertically", label]);
        }
      }
    };
    for (const button of root.querySelectorAll('button, a, summary, [role="option"]')) {
      if (!isCollapsed(button)) check(button.getBoundingClientRect(), button.parentElement, button.textContent.trim());
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walker.nextNode()) {
      const text = walker.currentNode;
      if (!text.data.trim() || isCollapsed(text.parentElement) ||
          text.parentElement.closest('[aria-hidden="true"]')) continue;
      range.selectNodeContents(text);
      for (const rect of range.getClientRects()) check(rect, text.parentElement, text.data.trim());
    }
    return issues.slice(0, 5);
  }, margin), { timeout: 5000, message: name }).toEqual([]);
};
