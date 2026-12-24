import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import ChatConsentCard from "../ChatConsentCard";

const render = (props = {}) =>
  renderToStaticMarkup(<ChatConsentCard onAgree={vi.fn()} {...props} />);

describe("ChatConsentCard", () => {
  it("names every AI and search company before the first message", () => {
    const html = render();
    expect(html).toContain("Trước khi trò chuyện");
    expect(html).toContain("tin nhắn, ảnh đính kèm và dữ liệu tập luyện liên quan");
    expect(html).toContain("DeepSeek và Google Gemini");
    expect(html).toContain("Brave Search");
    expect(html).toContain("Đồng ý xử lý dữ liệu và trò chuyện");
    expect(html).toContain('href="/quyen-rieng-tu/"');
  });

  it("only mentions the question for a guest", () => {
    const html = render({ guest: true });
    expect(html).toContain("gửi câu hỏi của bạn cho");
    expect(html).toContain("DeepSeek và Google Gemini");
    expect(html).not.toContain("ảnh đính kèm");
    expect(html).not.toContain("Brave Search");
  });

  it("shows the question that is waiting and says it will be sent", () => {
    const html = render({ question: "Ăn gì trước khi tập <chân>?" });
    expect(html).toContain("Câu hỏi của bạn");
    expect(html).toContain("Ăn gì trước khi tập &lt;chân&gt;?");
    expect(html).toContain("Đồng ý và gửi câu hỏi");
  });
});
