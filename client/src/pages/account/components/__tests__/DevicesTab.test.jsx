import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "@tanstack/react-query";

import viAccount from "../../../../i18n/locales/vi/account.json";
import enAccount from "../../../../i18n/locales/en/account.json";
import api from "../../../../utils/api";
import {
  getMySessions, revokeOtherSessions, revokeSession,
} from "../../../../services/authSession.service";
import DevicesTab from "../DevicesTab";

vi.mock("../../../../utils/api", () => ({ default: { get: vi.fn(), delete: vi.fn() } }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn(),
  useQueryClient: () => ({}),
  useMutation: vi.fn(),
}));

const i18n = createInstance();
await i18n.init({
  lng: "vi",
  resources: { vi: { account: viAccount }, en: { account: enAccount } },
  interpolation: { escapeValue: false },
});

const current = {
  id: "current", current: true, clientType: "web", deviceLabel: "Chrome · Windows",
  createdAt: "2026-12-01T06:03:00.000Z", lastUsedAt: "2026-12-17T08:15:00.000Z",
};
const phone = { ...current, id: "mobile", current: false, clientType: "ios", deviceLabel: null };

const render = (query, mutation = {}) => {
  useQuery.mockReturnValue(query);
  useMutation.mockReturnValue(mutation);
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <DevicesTab userId="user-a" />
    </I18nextProvider>,
  );
};

afterEach(() => vi.resetAllMocks());

describe("DevicesTab", () => {
  it("hiện khung chờ có nhãn và trạng thái rỗng riêng", () => {
    const loading = render({ isPending: true });
    expect(loading).toContain('role="status"');
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain("Đang tải danh sách thiết bị");
    const empty = render({ data: [] });
    expect(empty).toContain("Chưa có thiết bị nào đang đăng nhập.");
    expect(empty).not.toContain("Đăng xuất");
  });

  it("ẩn dữ liệu cũ khi có lỗi, chỉ rõ cách thử lại", () => {
    const html = render({ isError: true, error: new Error("bad response"), data: [current] });
    expect(html).toContain('role="alert"');
    expect(html).toContain("Không tải được danh sách thiết bị");
    expect(html).toContain("Thử lại");
    expect(html).not.toContain("bad response");
    expect(html).not.toContain(current.deviceLabel);
  });

  it("đánh dấu thiết bị hiện tại và không cho đăng xuất nó", () => {
    const html = render({ data: [current] });
    expect(html).toContain("Thiết bị này");
    expect(html).toContain("Chrome · Windows");
    expect(html).toContain("Trình duyệt web");
    expect(html).toContain("Dùng gần nhất");
    expect(html).toContain("Đăng nhập lúc");
    expect(html).toContain("17/12/2026");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<select");
  });

  it("dịch nền tảng, dùng nhãn dự phòng và chỉ hiện nút cho thiết bị khác", () => {
    const android = { ...phone, id: "tablet", clientType: "android" };
    const unknown = { ...phone, id: "other", clientType: "unrecognized" };
    const html = render({ data: [current, phone, android, unknown] });
    expect(html).toContain("Thiết bị không xác định");
    expect(html).toContain("Ứng dụng iPhone");
    expect(html).toContain("Ứng dụng Android");
    expect(html).not.toMatch(/>(?:web|ios|android|unrecognized)</);
    expect(html).not.toContain("Đăng xuất Chrome");
    expect(html.match(/>Đăng xuất<\/button>/g)).toHaveLength(3);
    expect(html).toContain("Đăng xuất các thiết bị khác");
    expect(html).not.toContain("<select");
  });

  it("khóa các nút khi gửi yêu cầu", () => {
    const html = render({ data: [current, phone] }, { isPending: true, variables: phone.id });
    expect(html.match(/disabled=""/g)).toHaveLength(2);
    expect(html).toContain('aria-busy="true"');
  });

  it("có bản dịch tiếng Anh cho mọi chuỗi mới", () => {
    expect(Object.keys(enAccount.devices).sort()).toEqual(Object.keys(viAccount.devices).sort());
    expect(enAccount.sidebar.devices).toBeTruthy();
  });
});

describe("dịch vụ quản lý phiên", () => {
  it("đọc danh sách qua axios và truyền tín hiệu hủy", async () => {
    const signal = new AbortController().signal;
    api.get.mockResolvedValue({ data: { success: true, data: { sessions: [current] } } });
    expect(await getMySessions({ signal })).toEqual([current]);
    expect(api.get).toHaveBeenCalledWith("/auth/sessions", { signal });
  });

  it("phân biệt thu hồi một phiên và mọi phiên khác", async () => {
    api.delete.mockResolvedValueOnce({ data: { success: true, data: { revoked: true } } })
      .mockResolvedValueOnce({ data: { success: true, data: { revokedCount: 2 } } });
    expect(await revokeSession(phone.id)).toEqual({ revoked: true });
    expect(await revokeOtherSessions()).toEqual({ revokedCount: 2 });
    expect(api.delete).toHaveBeenNthCalledWith(1, "/auth/sessions/mobile");
    expect(api.delete).toHaveBeenNthCalledWith(2, "/auth/sessions");
  });
});
