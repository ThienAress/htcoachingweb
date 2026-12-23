import "../mealDevice";
import { fireEvent, renderRouter, screen, testRouter } from "expo-router/testing-library";
import { waitFor } from "@testing-library/react-native";
import { appRoutes } from "../appRoutes";
import { administrator, coachMember, customer, order, trainer } from "../coachFixtures";
import { inbox, today } from "../customerFixtures";
import { fail, ok } from "../fixtures";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], isLoaded: () => true }));
jest.mock("expo-constants", () => ({
  __esModule: true,
  ...jest.requireActual("expo-constants"),
  default: {
    ...jest.requireActual("expo-constants").default,
    expoConfig: { version: "0.1.0", extra: { apiUrl: "https://api.example.invalid" } },
  },
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => "r0"),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock("expo-apple-authentication", () => ({ isAvailableAsync: async () => false }));
jest.mock("../../src/auth/providers", () => ({ googleCredentials: jest.fn() }));
jest.setTimeout(120_000);

const transport = jest.spyOn(global, "fetch");
afterAll(() => transport.mockRestore());
const id = "e".repeat(24);
const exercise = { id, name: "Bench Press", muscleGroup: "Chest", imageUrl: null, technicalDifficultyRating: 3 };
const details = { slug: "pho", area: "Vietnamese", category: "Chicken", prepTime: "30 phút", thumbnail: null };
const recipe = { id, name: "Phở", details };
const page = { page: 1, limit: 20, total: 1 };
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));

async function start(rights: typeof customer) {
  const { send, fetchImpl } = coachMember(rights);
  let saved = false;
  fetchImpl.mockImplementation((path: string, method: string) => {
    if (path.startsWith("/today/")) return ok(today);
    if (path.startsWith("/notifications")) return ok(inbox);
    if (path === "/orders/checkin-options") return ok([order]);
    if (path.startsWith("/exercises?")) return ok({
      ...page, items: [{ ...exercise, preview: "Nằm trên ghế phẳng." }], muscleGroups: ["Chest"],
    });
    if (path === "/exercises/" + id) return ok({ ...exercise, videoUrl: null, instructions: [], description: "" });
    if (path.startsWith("/recipes?")) return ok({ ...page, items: [recipe] });
    if (path.startsWith("/recipe-bookmarks?")) return ok({ ...page, total: saved ? 1 : 0, items: saved ? [recipe] : [] });
    if (path === "/recipes/pho?view=member") return ok({
      ...details, id, name: recipe.name, nameEn: "Pho", saved, sourceUrl: null,
      nutrition: null, tags: [], instructions: [], ingredients: [],
    });
    if (path === "/recipe-bookmarks/" + id) {
      saved = method === "PUT";
      return ok({ saved });
    }
    if (path === "/auth/logout") return ok({ loggedOut: true });
    return fail(404, "UNKNOWN", "Yêu cầu ngoài kịch bản.");
  });
  transport.mockImplementation((url, options) => send(String(url), options!));
  await renderRouter(appRoutes());
  return fetchImpl;
}

async function logout() {
  await testRouter.navigate("/account");
  await press("Đăng xuất trên thiết bị này");
  expect(await screen.findByText("Tiếp tục với Google")).toBeVisible();
}

it("khách mang bài vào lịch, quay lại cùng bài và đổi thư viện mà vẫn giữ đúng lịch trong phiên", async () => {
  await start(customer);
  await press("Hệ thống bài tập");
  expect(await screen.findByText("Nằm trên ghế phẳng.")).toBeVisible();
  await press("Xem bài Bench Press");
  await press("Thêm vào lịch tập PDF");
  expect(await screen.findByLabelText("Tên bài tập")).toHaveDisplayValue("Bench Press");
  expect(screen.getByLabelText("Tên buổi tập")).toHaveDisplayValue("Cơ ngực");
  await press("Thêm vào lịch");
  expect(await screen.findByText("1 buổi, 1 bài tập")).toBeVisible();
  await press("Quay lại");
  await press("Thêm vào lịch tập PDF");
  expect(await screen.findByLabelText("Tên bài tập")).toHaveDisplayValue("Bench Press");
  await press("Hủy");
  expect(await screen.findByText("1 buổi, 1 bài tập")).toBeVisible();
  await testRouter.navigate("/");
  await press("Công thức nấu ăn");
  await press("Xem công thức Phở");
  expect(await screen.findByText("Đánh giá cộng đồng")).toBeVisible();
  for (const label of ["Hệ thống bài tập", "Tính nhu cầu năng lượng (TDEE)"]) expect(screen.queryByLabelText(label)).toBeNull();
  await testRouter.navigate("/exercises");
  await press("Tạo lịch tập PDF");
  expect(await screen.findByText("1 buổi, 1 bài tập")).toBeVisible();
  expect(screen.queryByLabelText("Tên bài tập")).toBeNull();
  await logout();
});

it("danh sách đã lưu cập nhật sau mỗi lần lưu hoặc bỏ lưu từ chi tiết", async () => {
  await start(customer);
  await press("Công thức nấu ăn");
  await press("Đã lưu");
  expect(await screen.findByText("Bạn chưa lưu công thức nào.")).toBeVisible();
  await press("Tất cả công thức");
  await press("Xem công thức Phở");
  await press("Lưu công thức");
  await waitFor(() => expect(screen.getByLabelText("Bỏ lưu công thức")).toBeEnabled());
  await press("Quay lại");
  await press("Đã lưu");
  await press("Xem công thức Phở");
  await waitFor(() => expect(screen.getByLabelText("Bỏ lưu công thức")).toBeEnabled());
  await press("Bỏ lưu công thức");
  await waitFor(() => expect(screen.getByLabelText("Lưu công thức")).toBeEnabled());
  await press("Quay lại");
  expect(await screen.findByText("Bạn chưa lưu công thức nào.")).toBeVisible();
  expect(screen.getByLabelText("Đã lưu")).toBeChecked();
  await logout();
});

it.each([trainer, administrator])("HLV và quản trị vào hai thư viện qua Tài khoản · %j", async rights => {
  await start(rights);
  expect(await screen.findByLabelText("Check-in")).toBeVisible();
  await testRouter.navigate("/account");
  await press("Hệ thống bài tập");
  expect(await screen.findByLabelText("Xem bài Bench Press")).toBeVisible();
  expect(screen.queryByLabelText("Tính nhu cầu năng lượng (TDEE)")).toBeNull();
  await press("Quay lại");
  await press("Công thức nấu ăn");
  expect(await screen.findByLabelText("Xem công thức Phở")).toBeVisible();
  expect(screen.queryByLabelText("Thực đơn")).toBeNull();
  await testRouter.navigate("/workout-planner");
  expect(await screen.findByText("Chưa có bài tập trong lịch.")).toBeVisible();
  await logout();
});
