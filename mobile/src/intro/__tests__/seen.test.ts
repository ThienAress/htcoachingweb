const mockFile = { exists: false, create: jest.fn() };
const mockFailure = { on: false };
jest.mock("expo-file-system", () => ({
  Paths: { document: "file:///app" },
  File: jest.fn(() => {
    if (mockFailure.on) throw new Error("Không mở được bộ nhớ");
    return mockFile;
  }),
}));

const { introSeen, markIntroSeen } = jest.requireActual<typeof import("../seen")>("../seen");

beforeEach(() => { mockFile.exists = false; mockFailure.on = false; });

it("nhớ máy đã xem giới thiệu bằng một tệp trống", () => {
  expect(introSeen()).toBe(false);
  markIntroSeen();
  expect(mockFile.create).toHaveBeenCalledWith({ overwrite: true });
  mockFile.exists = true;
  expect(introSeen()).toBe(true);
});

it("không đọc hoặc ghi được bộ nhớ thì vẫn cho vào đăng nhập", () => {
  mockFailure.on = true;
  expect(introSeen()).toBe(true);
  expect(markIntroSeen).not.toThrow();
});
