import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./fixtures/overflow";
import { resizePage, VIEWPORTS } from "./fixtures/viewports";

const asUser = (page) =>
  page.route("**/api/**", (route) =>
    route.continue({
      headers: { ...route.request().headers(), "x-e2e-role": "user" },
    }),
  );

const collectQuestions = (page) => {
  const questions = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/ai/chat")) {
      questions.push(request.postDataJSON().message);
    }
  });
  return questions;
};

const openAssistant = async (page) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Mở HT Assistant" }).click();
  return page.getByRole("dialog", { name: "HT Assistant" });
};

const composerOf = (dialog) =>
  dialog.getByRole("textbox", { name: "Nhập câu hỏi cho HT Assistant" });

test.describe("AI consent on the web", () => {
  test("asks once, remembers the answer and can be withdrawn", async ({ page }) => {
    test.setTimeout(60_000);
    await asUser(page);
    const questions = collectQuestions(page);

    const dialog = await openAssistant(page);
    const heading = dialog.getByRole("heading", { name: "Trước khi trò chuyện" });
    await expect(heading).toBeFocused();
    await expect(dialog).toContainText("DeepSeek và Google Gemini");
    await expect(composerOf(dialog)).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: /Tính TDEE/ })).toHaveCount(0);

    await dialog.getByRole("button", { name: "Đồng ý xử lý dữ liệu và trò chuyện" }).click();
    await expect(composerOf(dialog)).toBeFocused();
    expect(questions).toEqual([]);
    await composerOf(dialog).fill("Khởi động bao lâu?");
    await composerOf(dialog).press("Enter");
    await expect(dialog.getByText("Phản hồi AI deterministic")).toBeVisible();
    expect(questions).toEqual(["Khởi động bao lâu?"]);

    const reopened = await openAssistant(page);
    await expect(composerOf(reopened)).toBeFocused();
    await reopened.getByRole("button", { name: "Quyền riêng tư" }).click();
    const privacy = page.getByRole("dialog", { name: "Quyền riêng tư" });
    await expect(privacy).toContainText("Bạn đã đồng ý trên trình duyệt này.");
    await expect(privacy.getByRole("link", { name: /Đọc Quyền riêng tư/ }))
      .toHaveAttribute("href", "/quyen-rieng-tu/");
    await page.keyboard.press("Escape");
    await expect(privacy).toHaveCount(0);
    await expect(composerOf(reopened)).toBeVisible();

    await reopened.getByRole("button", { name: "Quyền riêng tư" }).click();
    await privacy.getByRole("button", { name: "Rút lại đồng ý" }).click();
    const confirm = page.getByRole("dialog", { name: "Rút lại đồng ý?" });
    await expect(confirm.getByRole("button", { name: "Giữ nguyên" })).toBeFocused();
    await confirm.getByRole("button", { name: "Rút lại", exact: true }).click();
    await expect(reopened.getByRole("heading", { name: "Trước khi trò chuyện" })).toBeFocused();
    await expect(composerOf(reopened)).toHaveCount(0);

    const afterReload = await openAssistant(page);
    await expect(afterReload.getByRole("heading", { name: "Trước khi trò chuyện" })).toBeVisible();
    expect(questions).toEqual(["Khởi động bao lâu?"]);
  });

  test("keeps the question typed in the dock and sends it only after agreeing", async ({ page }) => {
    await asUser(page);
    const questions = collectQuestions(page);
    const question = "Tối nay tập chân thì nên ăn gì trước khi tập?";

    const dialog = await openAssistant(page);
    await expect(dialog.getByRole("heading", { name: "Trước khi trò chuyện" })).toBeVisible();
    await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
    await page.getByRole("button", { name: "Mở ô hỏi HT Assistant" }).click();
    const dock = page.getByPlaceholder("Hỏi bất kỳ điều gì về tập luyện & dinh dưỡng...");
    await dock.fill(question);
    await dock.press("Enter");

    await expect(dialog.getByRole("heading", { name: "Trước khi trò chuyện" })).toBeFocused();
    await expect(dialog.getByText(question)).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(composerOf(dialog)).toHaveCount(0);
    expect(questions).toEqual([]);

    await dialog.getByRole("button", { name: "Đồng ý và gửi câu hỏi" }).click();
    await expect(dialog.getByText("Phản hồi AI deterministic")).toBeVisible();
    expect(questions).toEqual([question]);
  });

  test("leaves an old conversation readable but locked until the person agrees", async ({ page }) => {
    // Màn nhỏ nhất: phần hỏi tự cuộn, nút đóng và cuộc trò chuyện cũ vẫn còn chỗ.
    await page.setViewportSize({ width: 320, height: 568 });
    await asUser(page);
    await page.route("**/api/ai/history", (route) => route.fulfill({
      json: { success: true, data: {
        conversationId: "conversation-old",
        messages: [
          { _id: "old-question", role: "user", content: "Khởi động bao lâu trước khi tập chân?" },
          { _id: "old-answer", role: "assistant", content: "Bạn nên khởi động 8 đến 10 phút." },
        ],
      } },
    }));

    const dialog = await openAssistant(page);
    await expect(dialog.getByText("Bạn nên khởi động 8 đến 10 phút.")).toBeVisible();
    const agree = dialog.getByRole("button", { name: "Đồng ý xử lý dữ liệu và trò chuyện" });
    await expect(agree).toBeVisible();
    await expect(dialog.getByTitle("Sao chép câu hỏi")).toHaveCount(1);
    await expect(dialog.getByTitle("Chỉnh sửa")).toHaveCount(0);

    await agree.scrollIntoViewIfNeeded();
    await expect(agree).toBeInViewport({ ratio: 0.95 });
    await expect(dialog.getByRole("button", { name: "Đóng", exact: true })).toBeInViewport({ ratio: 1 });

    await agree.click();
    await expect(composerOf(dialog)).toBeFocused();
    await expect(dialog.getByTitle("Chỉnh sửa")).toHaveCount(1);
  });

  test("tells a guest only the question is sent and fits every screen", async ({ page }) => {
    test.setTimeout(60_000);
    const dialog = await openAssistant(page);
    const card = dialog.getByRole("region", { name: "Trước khi trò chuyện" });
    await expect(card).toContainText("gửi câu hỏi của bạn cho DeepSeek và Google Gemini");
    await expect(card).not.toContainText("ảnh đính kèm");

    const agree = card.getByRole("button", { name: "Đồng ý xử lý dữ liệu và trò chuyện" });
    for (const viewport of VIEWPORTS) {
      await resizePage(page, viewport);
      await expectNoOverflow(page);
      await agree.scrollIntoViewIfNeeded();
      await expect(agree).toBeInViewport({ ratio: 0.95 });
      await expect(dialog.getByRole("button", { name: "Đóng", exact: true })).toBeInViewport({ ratio: 1 });
      const box = await agree.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    }
  });
});
