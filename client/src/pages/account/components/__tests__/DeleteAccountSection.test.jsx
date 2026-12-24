import { useMutation, useQuery } from "@tanstack/react-query";
import { createInstance } from "i18next";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { toast } from "react-toastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "../../../../context/AuthContext";
import viAccount from "../../../../i18n/locales/vi/account.json";
import enAccount from "../../../../i18n/locales/en/account.json";
import { deleteMyAccount, getDeletionPreview } from "../../../../services/account.service";
import api from "../../../../utils/api";
import AccountPage from "../../AccountPage";
import DeleteAccountSection from "../DeleteAccountSection";

vi.mock("../../../../utils/api", () => ({ default: { get: vi.fn(), delete: vi.fn() } }));
vi.mock("../../../../context/AuthContext", () => ({ useAuth: vi.fn() }));
const address = vi.hoisted(() => ({ search: "" }));
vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(), useSearchParams: () => [new URLSearchParams(address.search)],
}));
vi.mock("react-toastify", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: vi.fn(), useMutation: vi.fn(), useQueryClient: () => ({}), queryOptions: options => options,
}));
vi.mock("../../../../sections/Header/Header", () => ({ default: () => null }));
vi.mock("../../../../sections/Footer/Footer", () => ({ default: () => null }));
vi.mock("../../../../components/SEO", () => ({ default: () => null }));
vi.mock("../ProfileTab", () => ({ default: () => null }));
vi.mock("../OrdersTab", () => ({ default: () => null }));
vi.mock("../HistoryTab", () => ({ default: () => null }));
vi.mock("../ContractsTab", () => ({ default: () => null }));
vi.mock("../DevicesTab", () => ({ default: () => null }));
vi.mock("../EmailNotificationsTab", () => ({ default: () => null }));

const i18n = createInstance();
await i18n.init({
  lng: "vi",
  resources: { vi: { account: viAccount }, en: { account: enAccount } },
  interpolation: { escapeValue: false },
});

const preview = {
  walletBalance: 75000, packages: [{ package: "Nâng cao", sessions: 6 }],
  fitnessPlus: { planTitle: "Gói năm", endDate: "2027-04-12T18:00:00.000Z" },
  deletedGroups: ["Hồ sơ cá nhân"], retainedGroups: ["Chứng từ thanh toán"],
  requiresRecentLogin: false,
};
const empty = { ...preview, walletBalance: 0, packages: [], fitnessPlus: null };
const logout = vi.fn();
const ok = data => ({ data: { success: true, data } });
const render = (query = { data: preview }, mutation = {}, role = "user", page = false) => {
  useAuth.mockReturnValue({ user: { _id: "sample", name: "An", role }, logout });
  useQuery.mockReturnValue(query);
  useMutation.mockReturnValue(mutation);
  return renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      {page ? <AccountPage /> : <DeleteAccountSection userId="sample" />}
    </I18nextProvider>,
  );
};

afterEach(() => vi.resetAllMocks());

describe("mục tự xoá trên trang tài khoản", () => {
  it.each(["user", "trainer", "admin"])("quyền hiển thị cho %s", role => {
    const html = render({}, {}, role, true);
    expect(html.includes("Xoá tài khoản")).toBe(role === "user");
    expect(html).toContain("Thiết bị đăng nhập");
    expect(api.get).not.toHaveBeenCalled();
  });

  it("mở thẳng mục xoá khi tới từ trang hướng dẫn xóa tài khoản", () => {
    const data = { ...preview, trainerSubscriptions: [], trainerOrders: [], clientOrders: [] };
    expect(render({ data }, {}, "user", true)).not.toContain("Quyền lợi sẽ mất");
    address.search = "tab=deletion";
    const html = render({ data }, {}, "user", true);
    address.search = "";
    expect(html).toContain("Quyền lợi sẽ mất");
    expect(api.delete).not.toHaveBeenCalled();
  });

  it("chờ bản xem trước, ẩn dữ liệu cũ khi lỗi và cho thử lại", () => {
    expect(render({ isPending: true })).toContain('role="status"');
    const html = render({ isError: true, error: new Error("server error"), data: preview });
    expect(html).toContain('role="alert"');
    expect(html).toContain("Thử lại");
    expect(html).not.toContain("server error");
    expect(html).not.toContain("75.000");
  });

  it("nêu rõ hậu quả và bước chấp nhận trước khi xác nhận xoá", () => {
    const html = render();
    for (const label of ["75.000", "Nâng cao", "6 buổi", "Gói năm", "13/04/2027", "Hồ sơ cá nhân",
      "Chứng từ thanh toán", "không thể hoàn tác", "Tôi chấp nhận mất các quyền lợi trên"]) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain("Xoá vĩnh viễn");
    expect(html).not.toContain("<select");
    expect(api.delete).not.toHaveBeenCalled();
  });

  it.each([{ walletBalance: 1 }, { packages: preview.packages }, { fitnessPlus: preview.fitnessPlus }])(
    "từng quyền lợi riêng đều cần xác nhận mất mát", data => {
      expect(render({ data: { ...empty, ...data } })).toContain("Tôi chấp nhận mất các quyền lợi trên");
    },
  );

  it("hiện chính xác số dư bằng 0, không còn buổi và không có gói còn hạn", () => {
    const html = render({ data: empty });
    expect(html).toContain("0 ₫");
    expect(html).toContain("Không còn buổi tập.");
    expect(html).toContain("Không có gói HT Fitness+ còn hạn.");
    expect(html).not.toContain("Tôi chấp nhận");
    expect(html).toContain("Tiếp tục xoá tài khoản");
  });

  it("phiên cũ từ bản xem trước hoặc từ lúc xác nhận đều buộc đăng nhập lại", () => {
    const error = { response: { status: 403, data: { code: "REAUTH_REQUIRED" } } };
    for (const html of [
      render({ data: { ...preview, requiresRecentLogin: true } }),
      render({ data: preview }, { isError: true, error }),
    ]) {
      expect(html).toContain("đăng xuất và đăng nhập lại");
      expect(html).not.toContain("Tôi chấp nhận");
      expect(html).not.toContain("REAUTH_REQUIRED");
    }
  });

  it("khoá nút khi đang gửi, chỉ kết thúc phiên khi xoá thành công", async () => {
    const html = render({ data: preview }, { isPending: true });
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-busy="true"');
    const mutation = useMutation.mock.calls.at(-1)[0];
    const error = { response: { status: 503, data: { message: "server error" } } };
    await mutation.onError(error);
    expect(toast.error).toHaveBeenCalledWith("Hệ thống đang bận. Bạn vui lòng thử lại sau ít phút.");
    expect(logout).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    await mutation.onSuccess({ deleted: true });
    expect(toast.success).toHaveBeenCalledWith("Tài khoản đã được xoá.");
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it("có bản dịch song ngữ tương ứng", () => {
    expect(enAccount.sidebar.deletion).toBeTruthy();
    expect(Object.keys(enAccount.deletion).sort()).toEqual(Object.keys(viAccount.deletion).sort());
  });
});

describe("dịch vụ xoá bằng phiên web", () => {
  it("gọi axios qua đường dẫn v1 và chuyển tín hiệu huỷ", async () => {
    const signal = new AbortController().signal;
    api.get.mockResolvedValue(ok(preview));
    expect(await getDeletionPreview({ signal })).toEqual(preview);
    expect(api.get).toHaveBeenCalledWith("/v1/me/deletion-preview", { signal });
  });

  it.each([true, false])("gửi đúng hai xác nhận khi chấp nhận mất mát là %s", async acknowledgedLosses => {
    api.delete.mockResolvedValue(ok({ deleted: true }));
    expect(await deleteMyAccount(acknowledgedLosses)).toEqual({ deleted: true });
    expect(api.delete).toHaveBeenCalledWith("/v1/me", { data: { confirm: true, acknowledgedLosses } });
  });

  it("từ chối phản hồi không đủ thông tin trước và sau khi xoá", async () => {
    api.get.mockResolvedValue(ok({ ...preview, walletBalance: undefined }));
    api.delete.mockResolvedValue(ok({ deleted: false }));
    await expect(getDeletionPreview()).rejects.toThrow();
    await expect(deleteMyAccount(false)).rejects.toThrow();
  });
});
