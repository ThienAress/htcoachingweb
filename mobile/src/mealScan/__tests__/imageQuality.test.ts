import { encode } from "jpeg-js";
import { assess, measureJpeg } from "../imageQuality";

const good = { light: 128, contrast: 40, sharpness: 65 };

it("giữ các ngưỡng chặn và cảnh báo đúng như web", () => {
  expect(assess(319, 720, good).blocked).toMatch(/nhỏ/);
  expect(assess(720, 319, good).blocked).toMatch(/nhỏ/);
  expect(assess(320, 320, { ...good, light: 12 }).blocked).toMatch(/tối/);
  expect(assess(320, 320, { ...good, light: 248 }).blocked).toMatch(/sáng/);
  for (const light of [42, 238]) {
    expect(assess(320, 320, { light, contrast: 16, sharpness: 55 })).toEqual({ warnings: [] });
  }
  for (const light of [13, 41, 239, 247]) {
    expect(assess(640, 480, { light, contrast: 15.99, sharpness: 54.99 }).warnings).toHaveLength(3);
  }
});

it("đọc điểm ảnh JPEG đã thu nhỏ và đo độ sáng, tương phản, sắc nét", () => {
  const data = new Uint8Array(32 * 32 * 4).fill(255);
  const sample = () => measureJpeg(encode({ data, width: 32, height: 32 }, 100).data);
  expect(sample()).toEqual({ light: 255, contrast: 0, sharpness: 0 });
  for (let index = 0; index < data.length; index += 8) data.fill(0, index, index + 3);
  expect(sample().contrast).toBeGreaterThan(120);
  expect(sample().sharpness).toBeGreaterThan(60000);
});
