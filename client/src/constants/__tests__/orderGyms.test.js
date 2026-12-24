import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { ORDER_GYMS } from "../orderGyms";

describe("nơi tập của đơn hàng", () => {
  it("mỗi nơi có giá trị riêng, chọn Phú Đông không lưu thành Flora Novia", () => {
    expect(new Set(ORDER_GYMS).size).toBe(ORDER_GYMS.length);
    expect(ORDER_GYMS).toEqual(expect.arrayContaining(["Chung cư Flora Novia", "Chung cư Phú Đông Sky Garden"]));
  });

  it("web và app dùng cùng danh sách giá trị", () => {
    const source = fs.readFileSync(new URL("../../../../mobile/src/coach/packageLabels.ts", import.meta.url), "utf8");
    const list = source.slice(source.indexOf("export const places"), source.indexOf("export const placeLabel"));
    const saved = [...list.matchAll(/\["([^"]+)", "[^"]+"\]/g)].map(([, value]) => value);
    expect([...saved].sort()).toEqual([...ORDER_GYMS].sort());
  });
});
