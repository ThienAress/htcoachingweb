import "../mealDevice";
import NetInfo from "@react-native-community/netinfo";
import type { F1Customer, F1Intake } from "@htcoaching/contracts";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AuthGate } from "../../src/auth/AuthGate";
import { F1Customers } from "../../src/f1/F1Customers";
import { coachMember, trainer } from "../coachFixtures";
import { doneIntake, emptyIntake, f1Customer, heldCustomer } from "../f1Fixtures";
import { fail, ok } from "../fixtures";
import { restoreViewport, screenWidths, setViewport } from "../viewports";
import { tap } from "../tap";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));
afterEach(() => { restoreViewport(); jest.restoreAllMocks(); });

const root = "/f1-customers";
const at = (id: string) => root + "/" + id;
type Call = { method: string; path: string; body: Record<string, unknown> | undefined };
type Options = {
  customers?: F1Customer[]; deleted?: F1Customer[]; intake?: F1Intake; enabled?: boolean;
  answer?: (call: Call) => Response | Promise<Response> | undefined;
};
const purgeAt = new Date(Date.now() + 6.5 * 86_400_000).toISOString();

async function mount({ customers = [f1Customer, heldCustomer], deleted = [], intake = emptyIntake, enabled = true, answer }: Options = {}) {
  const context = coachMember({ ...trainer, clientsEnabled: true, f1Enabled: enabled });
  const store = { customers: [...customers], deleted: [...deleted], intake };
  const writes: Call[] = [];
  const reads: string[] = [];
  context.fetchImpl.mockImplementation(async (path: string, method: string, body: Call["body"]) => {
    const call = { method, path, body };
    if (method === "GET") reads.push(path);
    else writes.push(call);
    const special = await answer?.(call);
    if (special) return special;
    const id = path.split("/")[2];
    const customer = store.customers.find(item => item.id === id);
    if (path === "/deleted-f1-customers") return ok(store.deleted.map(({ id: key, code, name }) => ({ id: key, code, name, purgeAt })));
    if (path === root && method === "GET") return ok(store.customers.map(({ id: key, code, name, stage, readiness }) => ({ id: key, code, name, stage, readiness })));
    if (path === root) {
      const { fullName, ...rest } = body as { fullName: string };
      const created = { ...f1Customer, ...rest, id: "c".repeat(24), code: "F1-0003", name: fullName } as F1Customer;
      store.customers.unshift(created);
      return ok(created);
    }
    if (path.endsWith("/restore")) {
      const back = store.deleted.find(item => item.id === id)!;
      store.deleted = [];
      store.customers.push(back);
      return ok(back);
    }
    if (!customer) return fail(404, "F1_CUSTOMER_NOT_FOUND", "Không tìm thấy khách F1 này trong danh sách của bạn.");
    if (method === "DELETE") {
      store.customers = store.customers.filter(item => item !== customer);
      store.deleted.push(customer);
      return ok({ id, purgeAt });
    }
    if (path.endsWith("/intake/submit")) {
      const { fullName: _, ...info } = (body as F1Intake).customerInfo;
      const done = { ...customer, ...info, stage: "assessment", readiness: "ready", testPermission: "full_test" } as F1Customer;
      store.customers = store.customers.map(item => item === customer ? done : item);
      return ok(done);
    }
    if (path.endsWith("/test-permission")) {
      const done = { ...customer, readiness: "caution", testPermission: "modified_test" } as F1Customer;
      store.customers = store.customers.map(item => item === customer ? done : item);
      return ok(done);
    }
    if (path.endsWith("/intake")) {
      if (method === "PATCH") store.intake = { ...store.intake, ...body, started: true, submitted: false } as F1Intake;
      return ok(store.intake);
    }
    return ok(customer);
  });
  const leave = jest.fn();
  const view = (shown: boolean) => <AuthGate session={context.session}>{shown ? <F1Customers leave={leave} /> : null}</AuthGate>;
  const { rerender } = await render(view(true));
  return { ...context, store, writes, reads, leave, show: (shown: boolean) => rerender(view(shown)) };
}
const type = async (label: string, value: string) => fireEvent.changeText(await screen.findByLabelText(label), value);
const flip = async (label: string, value = true) => fireEvent(await screen.findByLabelText(label), "valueChange", value);
const openFirst = () => tap(/^Mở Đặng Bảo Anh/);
const openHeld = () => tap(/^Mở Trần Minh Quân/);
const step = (text: string) => screen.findByText(text);

it.each(screenWidths)("danh sách, tìm không dấu, mở hồ sơ rồi quay lại, ở %i px", async width => {
  setViewport(width, 1.3);
  const { leave, reads } = await mount();
  expect(await screen.findByLabelText("Mở Đặng Bảo Anh, chờ khảo sát, đang chờ")).toBeVisible();
  expect(screen.getByLabelText("Mở Trần Minh Quân, chờ đánh giá thể chất, tạm hoãn")).toBeVisible();
  await type("Tìm khách theo tên hoặc mã", "dang bao");
  expect(screen.getByText("1 khách")).toBeVisible();
  expect(screen.queryByLabelText(/^Mở Trần Minh Quân/)).toBeNull();
  await type("Tìm khách theo tên hoặc mã", "khong co");
  expect(screen.getByText("Không tìm thấy khách phù hợp.")).toBeVisible();
  await type("Tìm khách theo tên hoặc mã", "0001");
  await openFirst();
  expect(await screen.findByText("Hồ sơ khách F1")).toBeVisible();
  expect(await screen.findByText("bao.anh@gmail.com")).toBeVisible();
  expect(screen.getByLabelText("Hồ sơ cơ bản, đã xong")).toBeVisible();
  expect(screen.getByLabelText("Khảo sát, đang chờ")).toBeVisible();
  expect(screen.getByLabelText("Dự đoán kết quả, chưa tới")).toBeVisible();
  await tap("Danh sách khách F1");
  await tap("Khách của tôi");
  expect(leave).toHaveBeenCalledTimes(1);
  // Từ khóa tìm không được nằm trên đường dẫn.
  expect(new Set(reads)).toEqual(new Set([root, at(f1Customer.id)]));
});

it("tạo khách: báo từng ô sai theo đúng luật của web rồi mở hồ sơ mới", async () => {
  const { writes } = await mount({ customers: [] });
  expect(await screen.findByText(/^Chưa có khách F1 nào/)).toBeVisible();
  await tap("Thêm khách");
  await tap("Tạo khách");
  expect(await screen.findByText("Còn 6 mục cần xem lại, đang báo đỏ ở trên.")).toBeVisible();
  await type("Họ và tên", "Bảo Anh");
  await type("Tuổi", "101");
  await tap("Nữ");
  await type("Nghề nghiệp", "Kế toán");
  await type("Số điện thoại", "09000");
  await type("Email", "bao.anh@example.com");
  expect(screen.getByText("Còn 4 mục cần xem lại, đang báo đỏ ở trên.")).toBeVisible();
  await type("Họ và tên", "Lê Bảo Anh");
  await type("Tuổi", "28");
  await type("Số điện thoại", "0900000009");
  await type("Email", "Bao.Anh@gmail.com");
  await tap("Tạo khách");
  expect(await screen.findByText("Đã tạo khách Lê Bảo Anh.")).toBeVisible();
  expect(writes).toEqual([{ method: "POST", path: root, body: {
    fullName: "Lê Bảo Anh", age: 28, gender: "female", occupation: "Kế toán", phone: "0900000009", email: "bao.anh@gmail.com",
  } }]);
  expect(await screen.findByLabelText("Làm khảo sát")).toBeVisible();
});

async function fillCustomer() {
  await tap("Thêm khách");
  await type("Họ và tên", "Lê Bảo Anh");
  await type("Tuổi", "28");
  await tap("Nữ");
  await type("Nghề nghiệp", "Kế toán");
  await type("Số điện thoại", "0900000009");
  await type("Email", "bao.anh@gmail.com");
}

it("mất phản hồi khi tạo thì dò lại, không tạo thêm khách để khỏi tốn hạn mức", async () => {
  let lost = true;
  const { store, writes, show } = await mount({ answer: ({ method, path }) => {
    if (method !== "POST" || path !== root || !lost) return undefined;
    lost = false;
    store.customers.unshift({ ...f1Customer, id: "d".repeat(24), name: "Lê Bảo Anh" });
    throw new TypeError("mất mạng");
  } });
  await fillCustomer();
  await tap("Tạo khách");
  expect(await screen.findByText(/Kiểm tra Wi-Fi/)).toBeVisible();
  // Khóa máy rồi mở lại vẫn còn nguyên phần đã nhập và vẫn nhớ lần gửi trước.
  await show(false);
  await show(true);
  expect(await screen.findByLabelText("Họ và tên")).toHaveProp("value", "Lê Bảo Anh");
  await tap("Tạo khách");
  expect(await screen.findByText(/đã được tạo ở lần gửi trước/)).toBeVisible();
  expect(writes).toHaveLength(1);
});

it("hết hạn mức thì báo rõ, bỏ form phải xác nhận", async () => {
  const text = "Bạn đã tạo đủ số khách F1 theo gói hiện tại, tính cả khách đã xóa.";
  await mount({ answer: ({ method }) => method === "POST" ? fail(403, "F1_QUOTA_EXCEEDED", text) : undefined });
  await fillCustomer();
  await tap("Tạo khách");
  expect(await screen.findByText(text)).toBeVisible();
  await tap("Danh sách khách F1");
  expect(await screen.findByText("Bỏ thông tin đang nhập?")).toBeVisible();
  await tap("Nhập tiếp");
  expect(screen.getByLabelText("Họ và tên")).toHaveProp("value", "Lê Bảo Anh");
  await tap("Danh sách khách F1");
  await tap("Xác nhận: Bỏ");
  expect(await screen.findByLabelText("Thêm khách")).toBeVisible();
});

it.each([320, 390])("khảo sát sáu bước: chặn thiếu, lưu nháp từng bước rồi hoàn tất, ở %i px", async width => {
  setViewport(width, 1.3);
  const { writes } = await mount();
  await openFirst();
  await tap("Làm khảo sát");
  await step("Bước 1 trên 6: Thông tin");
  await type("Tuổi", "9");
  await tap("Tiếp tục");
  expect(await screen.findByText("Tuổi cần từ 10 đến 100.")).toBeVisible();
  expect(screen.getByText("Còn 1 mục cần xem lại, đang báo đỏ ở trên.")).toBeVisible();
  await type("Tuổi", "31");
  await tap("Tiếp tục");

  await step("Bước 2 trên 6: Sức khỏe");
  expect(screen.queryByLabelText("Vị trí đau hoặc khó chịu")).toBeNull();
  await flip("Hiện tại có đau hoặc khó chịu không?");
  await type("Vị trí đau hoặc khó chịu", "gối trái, , lưng dưới");
  await tap("Tăng mức độ đau");
  await tap("Tiếp tục");

  await step("Bước 3 trên 6: Lối sống");
  await type("Số bữa mỗi ngày (bữa)", "30");
  await tap("Tiếp tục");
  expect(await screen.findByText("Số bữa mỗi ngày cần từ 1 đến 10.")).toBeVisible();
  await type("Số bữa mỗi ngày (bữa)", "3");
  await tap("Vừa");
  await tap("Tiếp tục");

  await step("Bước 4 trên 6: Chỉ số cơ thể");
  await tap("Tiếp tục");
  expect(await screen.findByText("Còn 2 mục cần xem lại, đang báo đỏ ở trên.")).toBeVisible();
  await type("Chiều cao (cm)", "160");
  await type("Cân nặng (kg)", "55,5");
  expect(screen.getByText("21,7")).toBeVisible();
  await tap("Tiếp tục");

  await step("Bước 5 trên 6: Tập luyện và mục tiêu");
  await tap("Mới");
  await tap("Giảm mỡ");
  await tap("Tiếp tục");
  expect(await screen.findByText("Vui lòng nhập khách đã nghỉ tập bao lâu.")).toBeVisible();
  await type("Đã nghỉ tập bao lâu", "6 tháng");
  await type("Các môn đã từng tập", "Gym, boxing");
  await tap("Tiếp tục");

  await step("Bước 6 trên 6: Đồng ý");
  await tap("Hoàn tất khảo sát");
  expect(await screen.findByText("Khách cần đồng ý lưu dữ liệu.")).toBeVisible();
  await flip("Đồng ý lưu dữ liệu");
  await flip("Đồng ý để hệ thống phân tích dữ liệu");
  await tap("Hoàn tất khảo sát");
  expect(await screen.findByText("Đã hoàn tất khảo sát của Đặng Bảo Anh. Kết quả: đánh giá đầy đủ.")).toBeVisible();
  expect(await screen.findByLabelText("Xem lại khảo sát")).toBeVisible();

  const intake = at(f1Customer.id) + "/intake";
  expect(writes.map(({ method, path, body }) => [method, path, body?.step])).toEqual([
    ...[1, 2, 3, 4, 5].map(item => ["PATCH", intake, item]), ["POST", intake + "/submit", undefined],
  ]);
  expect(writes[1]!.body).toEqual({ step: 2, healthScreening: {
    ...emptyIntake.healthScreening, hasPainNow: true, painLocation: ["gối trái", "lưng dưới"], painLevel: 1,
  } });
  expect(writes[5]!.body).toMatchObject({
    customerInfo: { age: 31 }, bodyMetrics: { heightCm: 160, weightKg: 55.5, waistCm: null }, lifestyleNutrition: { mealsPerDay: 3, stressLevel: "medium" },
    trainingProfileGoal: { trainingExperience: "beginner", breakDuration: "6 tháng", sportsHistory: ["Gym", "boxing"], trainingDaysPerWeek: null },
    consent: { allowDataStorage: true, allowMediaStorage: false, allowAiAnalysis: true },
  });
}, 40_000);

it("khóa máy và mất mạng vẫn giữ phần đang nhập, lưu nháp để sau rồi mở lại đúng bước", async () => {
  const listeners = new Set<Parameters<typeof NetInfo.addEventListener>[0]>();
  jest.spyOn(NetInfo, "addEventListener").mockImplementation(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  });
  const network = (isConnected: boolean) => act(async () => { listeners.forEach(listener => listener({ isConnected } as never)); });
  const { writes, show } = await mount({ intake: { ...emptyIntake, started: true, step: 3 } });
  await openFirst();
  await tap("Làm khảo sát");
  await step("Bước 4 trên 6: Chỉ số cơ thể");
  await type("Chiều cao (cm)", "160");
  await show(false);
  await show(true);
  expect(await screen.findByLabelText("Chiều cao (cm)")).toHaveProp("value", "160");
  await network(false);
  expect(await screen.findByText(/Bạn cứ nhập tiếp/)).toBeVisible();
  expect(screen.getByLabelText("Lưu nháp và để sau")).toBeDisabled();
  await network(true);
  await tap("Lưu nháp và để sau");
  expect(await screen.findByText("Đã lưu nháp khảo sát của Đặng Bảo Anh.")).toBeVisible();
  expect(writes).toEqual([{ method: "PATCH", path: at(f1Customer.id) + "/intake",
    body: { step: 4, bodyMetrics: { ...emptyIntake.bodyMetrics, heightCm: 160 } } }]);
});

it("khảo sát đã hoàn tất: xem lại không ghi gì, sửa thì chỉ gửi khi hoàn tất lại", async () => {
  const { writes } = await mount({ customers: [heldCustomer], intake: doneIntake });
  await openHeld();
  await tap("Xem lại khảo sát");
  await step("Bước 1 trên 6: Thông tin");
  await tap("Tiếp tục");
  await step("Bước 2 trên 6: Sức khỏe");
  await tap("Thoát");
  expect(await screen.findByText("Hồ sơ khách F1")).toBeVisible();
  await tap("Xem lại khảo sát");
  await type("Nghề nghiệp", "Giáo viên");
  await tap("Thoát");
  expect(await screen.findByText("Khảo sát đã hoàn tất trước đó vẫn giữ nguyên.")).toBeVisible();
  await tap("Ở lại");
  for (let index = 0; index < 5; index++) await tap("Tiếp tục");
  await step("Bước 6 trên 6: Đồng ý");
  expect(screen.getByText(/^Hoàn tất lại sẽ thay kết quả khảo sát cũ/)).toBeVisible();
  expect(writes).toEqual([]);
  await tap("Hoàn tất khảo sát");
  expect(await screen.findByText(/^Đã hoàn tất khảo sát/)).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]!.body).toMatchObject({ customerInfo: { occupation: "Giáo viên" }, trainingProfileGoal: { sportsHistory: ["Gym", "Boxing"] } });
}, 20_000);

it("khách đang tạm hoãn: thấy lý do, HLV phải tự chọn quyết định", async () => {
  const { writes } = await mount();
  await openHeld();
  expect(await screen.findByText("Dấu hiệu cảnh báo: Đau ngực, Mất thăng bằng")).toBeVisible();
  expect(screen.getByText("Mức độ đau: 6")).toBeVisible();
  await tap("Xem xét và quyết định");
  await tap("Lưu quyết định");
  expect(await screen.findByText("Hãy chọn một quyết định.")).toBeVisible();
  expect(writes).toEqual([]);
  await tap("Duyệt test điều chỉnh");
  await type("Ghi chú của HLV", "Đã xem giấy bác sĩ");
  await tap("Lưu quyết định");
  expect(await screen.findByText("Đã lưu quyết định: đánh giá có điều chỉnh.")).toBeVisible();
  expect(writes).toEqual([{ method: "PUT", path: at(heldCustomer.id) + "/test-permission",
    body: { decision: "approve_modified_test", note: "Đã xem giấy bác sĩ" } }]);
  expect(screen.getByLabelText("Đổi quyết định")).toBeVisible();
});

it("xóa rồi khôi phục, bấm lại sau khi mất phản hồi vẫn xong", async () => {
  const gone = (code: string) => fail(409, code, "Đã xong từ lần trước.");
  const { store, writes } = await mount({ answer: ({ method, path }) => {
    if (method === "DELETE") {
      store.customers = [f1Customer];
      store.deleted = [heldCustomer];
      return gone("F1_CUSTOMER_SOFT_DELETED");
    }
    return undefined;
  } });
  await openHeld();
  await tap("Xóa khách");
  expect(await screen.findByText(/Khách đã tạo vẫn tính vào giới hạn của gói/)).toBeVisible();
  await tap("Xác nhận: Xóa khách");
  expect(await screen.findByText(/^Đã xóa Trần Minh Quân/)).toBeVisible();
  await waitFor(() => expect(screen.queryByLabelText(/^Mở Trần Minh Quân/)).toBeNull());
  await tap("Khách đã xóa");
  expect(await screen.findByText("F1-0002, còn 7 ngày để khôi phục")).toBeVisible();
  await tap("Khôi phục Trần Minh Quân");
  await tap("Xác nhận: Khôi phục");
  expect(await screen.findByText("Đã khôi phục Trần Minh Quân.")).toBeVisible();
  expect(await screen.findByLabelText(/^Mở Trần Minh Quân/)).toBeVisible();
  expect(writes.map(({ method, path }) => [method, path])).toEqual([["DELETE", at(heldCustomer.id)], ["POST", at(heldCustomer.id) + "/restore"]]);
});

it("mất quyền F1 giữa chừng thì hỏi lại quyền và ẩn cả khu", async () => {
  const { capabilities } = await mount({ answer: ({ path }) => path === root ? undefined
    : fail(403, "TRAINER_ENTITLEMENT_REQUIRED", "Khu khách F1 chưa mở cho tài khoản của bạn.") });
  await screen.findByLabelText(/^Mở Trần Minh Quân/);
  capabilities.mockResolvedValue(ok({ ...trainer, clientsEnabled: true, f1Enabled: false }));
  await openHeld();
  await waitFor(() => expect(capabilities).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByText("Hồ sơ khách F1")).toBeNull());
  expect(screen.queryByText("Trần Minh Quân")).toBeNull();
});
