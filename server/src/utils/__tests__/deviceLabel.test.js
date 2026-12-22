import { describe, expect, it } from "vitest";
import { deviceLabel } from "../deviceLabel.js";

describe("nhãn thiết bị", () => {
  it.each([
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/125.0 Safari/537.36", "Chrome · Windows"],
    ["Mozilla/5.0 (Windows NT 10.0) Chrome/122.0 Safari/537.36 Edg/122.0", "Edge · Windows"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 14.2) Gecko/20100101 Firefox/124.0", "Firefox · macOS"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X) Version/17.2 Safari/605.1.15", "Safari · macOS"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Version/17.4 Mobile/15 Safari/604", "Safari · iPhone"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 15_3 like Mac OS X) CriOS/112.0 Mobile/15 Safari/604", "Chrome · iPhone"],
    ["Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0 Mobile Safari/537.36", "Chrome · Android"],
    ["Mozilla/5.0 (Linux; Android 11) Chrome/116.0 Coc_Coc_Browser/104.0 Mobile Safari/537.36", "Cốc Cốc · Android"],
    ["Mozilla/5.0 (Android 12) Gecko/110.0 Firefox/110.0", "Firefox · Android"],
  ])("chỉ giữ tên trình duyệt và hệ điều hành (%#)", (ua, expected) => {
    expect(deviceLabel(ua)).toBe(expected);
  });

  it.each([undefined, null, "", ["Windows Chrome/12"], "unknown", "Chrome/101", "Windows", "a".repeat(5000)])(
    "không lưu chuỗi không nhận diện được (%#)",
    (ua) => expect(deviceLabel(ua)).toBeNull(),
  );
});
