import { createInstance } from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "../../../context/AuthContext";
import en from "../../../i18n/locales/en/legal.json";
import vi_ from "../../../i18n/locales/vi/legal.json";
import AccountDeletionPage from "../AccountDeletionPage";
import PrivacyPage from "../PrivacyPage";

const links = vi.hoisted(() => []);
vi.mock("../../../context/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("../../../components/SEO", () => ({ default: () => null }));
vi.mock("react-router-dom", async (load) => {
  const real = await load();
  return { ...real, Link: (props) => { links.push(props); return <real.Link {...props} />; } };
});

const i18n = createInstance();
await i18n.init({
  lng: "vi", resources: { vi: { legal: vi_ }, en: { legal: en } }, interpolation: { escapeValue: false },
});

const render = async (Page, { user = null, lng = "vi" } = {}) => {
  links.length = 0;
  useAuth.mockReturnValue({ user });
  await i18n.changeLanguage(lng);
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}><MemoryRouter><Page /></MemoryRouter></I18nextProvider>,
  );
};
const shape = (value) => {
  if (Array.isArray(value)) return value.map(shape);
  return value && typeof value === "object"
    ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)]))
    : (String(value).match(/<\w+>|\{\{\w+\}\}/g) ?? []).sort().join();
};

afterEach(() => vi.clearAllMocks());

describe("trang Quyền riêng tư và Xóa tài khoản", () => {
  it("bản tiếng Anh có đủ mục, đủ dòng và đủ liên kết như bản tiếng Việt", () => {
    expect(shape(en)).toEqual(shape(vi_));
  });

  it.each([["vi", vi_], ["en", en]])("trang Quyền riêng tư (%s) hiện đủ nội dung, một tiêu đề lớn, mục lục trỏ đúng mục", async (lng, copy) => {
    const html = await render(PrivacyPage, { lng });
    expect(html.match(/<h1/g)).toHaveLength(1);
    for (const id of ["collect", "use", "share", "keep", "rights", "contact"]) {
      expect(html).toContain(`href="#${id}"`);
      expect(html).toContain(`<section id="${id}"`);
      expect(html).toContain(copy.privacy[id].title);
    }
    for (const [name] of [...copy.privacy.collect.rows, ...copy.privacy.share.rows, ...copy.privacy.keep.rows]) {
      expect(html).toContain(name);
    }
    expect(html).toContain('href="mailto:hoangthiengym99@gmail.com"');
    expect(html).toContain('href="tel:0934215227"');
    expect(html).toContain('href="/xoa-tai-khoan/"');
    expect(html).not.toMatch(/privacy\.|\{\{|&lt;/);
  });

  it("khách chưa đăng nhập được đưa qua đăng nhập rồi về thẳng mục xóa tài khoản", async () => {
    const html = await render(AccountDeletionPage);
    expect(html.match(/<h1/g)).toHaveLength(1);
    for (const text of ["<strong>Xóa vĩnh viễn</strong>", "Đăng nhập để xóa tài khoản", "Dữ liệu bị xóa", "Dữ liệu được giữ lại"]) {
      expect(html).toContain(text);
    }
    expect(links.find(({ to }) => to === "/login").state).toEqual({ from: "/account?tab=deletion" });
    expect(html).not.toMatch(/deletion\.|\{\{|&lt;/);
  });

  it("khách đã đăng nhập mở thẳng mục xóa, HLV và quản trị viên chỉ thấy cách gửi yêu cầu", async () => {
    expect(await render(AccountDeletionPage, { user: { role: "user" } })).toContain('href="/account?tab=deletion"');
    for (const role of ["trainer", "admin"]) {
      const html = await render(AccountDeletionPage, { user: { role } });
      expect(html).not.toContain("/account");
      expect(html).toContain("Không đăng nhập được, hoặc bạn là HLV");
    }
  });
});
