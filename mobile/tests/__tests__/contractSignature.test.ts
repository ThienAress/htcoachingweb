import { inflateSync } from "node:zlib";
import { contractSignature, maxSignatureBytes } from "@htcoaching/contracts";
import { digits, endAfter, groupDigits, money } from "../../src/contracts/labels";
import { deflate, encodePng, toBase64 } from "../../src/contracts/png";
import { drawStrokes, hasInk, strokePath, type Point } from "../../src/contracts/signature";

const crc = (bytes: Buffer) => {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return (value ^ 0xffffffff) >>> 0;
};

/** Đọc PNG độc lập với code đang kiểm: đúng chữ ký tệp, đúng CRC, giải nén bằng zlib của Node. */
function readPng(file: Buffer) {
  expect(file.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const parts: Record<string, Buffer> = {};
  for (let at = 8; at < file.length;) {
    const length = file.readUInt32BE(at);
    const body = file.subarray(at + 4, at + 8 + length);
    expect(file.readUInt32BE(at + 8 + length)).toBe(crc(body));
    parts[body.toString("latin1", 0, 4)] = body.subarray(4);
    at += 12 + length;
  }
  expect(Object.keys(parts)).toEqual(["IHDR", "IDAT", "IEND"]);
  return { columns: parts.IHDR!.readUInt32BE(0), rows: parts.IHDR!.readUInt32BE(4), lines: inflateSync(parts.IDAT!) };
}
const wave = (turns: number): Point[] => Array.from({ length: turns * 12 }, (_, i) =>
  [10 + (i * 1.7) % 320, 95 + Math.sin(i / 2.1) * 80] as const);

it("nén đúng với mọi độ dài đoạn lặp và mọi giá trị byte", () => {
  const runs = [1, 2, 3, 4, 10, 11, 12, 13, 257, 258, 259, 260, 261, 516, 517, 520, 9000].flatMap((length, index) => Array<number>(length).fill(index * 15));
  for (const bytes of [Uint8Array.from(runs), Uint8Array.from({ length: 256 }, (_, i) => i), new Uint8Array(), new Uint8Array(200_000).fill(255)]) {
    expect(Buffer.from(inflateSync(deflate(bytes)))).toEqual(Buffer.from(bytes));
  }
  for (const text of ["", "a", "ab", "abc", "abcd"]) expect(toBase64(Buffer.from(text))).toBe(Buffer.from(text).toString("base64"));
});

it("ảnh chữ ký mở được, nền trắng, có nét và đủ nhỏ để máy chủ nhận", () => {
  const drawn = drawStrokes([wave(60), wave(20)], 350, 210);
  const file = Buffer.from(encodePng(drawn));
  const { columns, rows, lines } = readPng(file);
  expect([columns, rows]).toEqual([700, 420]);
  const pixels = Buffer.concat(Array.from({ length: rows }, (_, row) => lines.subarray(row * (columns + 1) + 1, (row + 1) * (columns + 1))));
  expect(pixels).toEqual(Buffer.from(drawn.pixels));
  expect([pixels[0], pixels.at(-1), pixels.reduce((low, value) => Math.min(low, value), 255)]).toEqual([255, 255, 23]);
  expect(file.length).toBeLessThan(maxSignatureBytes);
  expect(contractSignature.safeParse("data:image/png;base64," + toBase64(file)).success).toBe(true);
});

it("chạm nhầm thì chưa tính là chữ ký", () => {
  expect(hasInk([])).toBe(false);
  expect(hasInk([[[10, 10]], [[40, 40], [50, 50]]])).toBe(false);
  expect(hasInk([wave(3)])).toBe(true);
  expect(strokePath([[10, 10]])).toBe("M10.0 10.0L10.1 10.0");
});

it("tính ngày kết thúc theo tháng và chèn dấu chấm cho số tiền", () => {
  expect(endAfter("2027-01-01", 3)).toBe("2027-03-31");
  expect(endAfter("2026-12-28", 3)).toBe("2027-03-27");
  expect(endAfter("2026-11-30", 3)).toBe("2027-02-28");
  expect(endAfter("2027-01-31", 1)).toBe("2027-02-28");
  expect(endAfter("2026-12-25", 1)).toBe("2027-01-24");
  expect([digits("0.500.000đ"), groupDigits("6000000"), groupDigits("abc"), money(6000000)]).toEqual(["500000", "6.000.000", "", "6.000.000\u00a0đ"]);
});
