import { encode } from "jpeg-js";
import { ImageManipulator } from "expo-image-manipulator";
import { removeTemporary } from "../../meals/pickPhoto";
import { preparePhoto } from "../preparePhoto";

const mockSizes = new Map<string, number>();
let mockSample: Uint8Array;
jest.mock("expo-file-system", () => ({
  File: class {
    uri: string;
    constructor(uri: string) { this.uri = uri; }
    get size() { return mockSizes.get(this.uri); }
    bytes() { return Promise.resolve(mockSample); }
  },
}));
jest.mock("../../meals/pickPhoto", () => ({ removeTemporary: jest.fn() }));
jest.mock("expo-image-manipulator", () => ({
  ImageManipulator: { manipulate: jest.fn() }, SaveFormat: { JPEG: "jpeg" },
}));

const resize = jest.fn();
const release = jest.fn();
const saveAsync = jest.fn();

beforeEach(() => {
  mockSizes.clear();
  mockSample = encode({ width: 16, height: 16, data: new Uint8Array(1024).fill(120) }, 100).data;
  const image = { width: 1600, height: 1200, saveAsync, release };
  (ImageManipulator.manipulate as jest.Mock).mockReturnValue({ resize, renderAsync: async () => image, release });
  saveAsync.mockReset().mockResolvedValueOnce({ uri: "sample" });
});

it("đo trên mẫu 160 px, hạ kích thước từng nấc và xóa tệp vượt giới hạn", async () => {
  mockSizes.set("source", 500_000).set("large", 307_201).set("small", 307_200);
  saveAsync.mockResolvedValueOnce({ uri: "large" }).mockResolvedValueOnce({ uri: "small" });
  expect(await preparePhoto("source")).toMatchObject({ uri: "small" });
  expect(resize.mock.calls).toEqual([[{ width: 160, height: 120 }], [{ width: 1280, height: 960 }], [{ width: 1024, height: 768 }]]);
  expect(removeTemporary).toHaveBeenCalledWith("sample");
  expect(removeTemporary).toHaveBeenCalledWith("large");
  expect(removeTemporary).not.toHaveBeenCalledWith("small");
  expect(release).toHaveBeenCalledTimes(8);
});

it("từ chối mẫu lỗi, dọn cả tham chiếu native và tệp mẫu", async () => {
  mockSample = new Uint8Array([1, 2, 3]);
  await expect(preparePhoto("source")).rejects.toThrow();
  expect(removeTemporary).toHaveBeenCalledWith("sample");
  expect(release).toHaveBeenCalledTimes(4);
});
