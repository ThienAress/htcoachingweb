const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

function crc32(bytes: Uint8Array) {
  let value = 0xffffffff;
  for (const byte of bytes) value = crcTable[(value ^ byte) & 255]! ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array) {
  let [a, b] = [1, 0];
  for (let i = 0; i < bytes.length;) {
    // 3800 byte cộng dồn vẫn chưa tràn số nên chỉ cần lấy dư một lần.
    for (const end = Math.min(bytes.length, i + 3800); i < end; i += 1) {
      a += bytes[i]!;
      b += a;
    }
    a %= 65521;
    b %= 65521;
  }
  return b * 65536 + a;
}

const word = (value: number) => [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];

/** Nén kiểu zlib với bảng mã cố định, chỉ gộp các đoạn lặp cùng một giá trị. Chữ ký gần như toàn nền trắng nên chừng đó là đủ nhỏ. */
export function deflate(bytes: Uint8Array) {
  const out = [0x78, 0x01];
  let [held, count] = [0, 0];
  const put = (value: number, bits: number) => {
    held |= value << count;
    count += bits;
    while (count >= 8) {
      out.push(held & 255);
      held >>>= 8;
      count -= 8;
    }
  };
  // Mã Huffman ghi từ bit cao, các số khác ghi từ bit thấp.
  const code = (value: number, bits: number) => {
    for (let bit = bits - 1; bit >= 0; bit -= 1) put((value >>> bit) & 1, 1);
  };
  const symbol = (value: number) => {
    if (value < 144) code(0x30 + value, 8);
    else if (value < 256) code(0x190 + value - 144, 9);
    else if (value < 280) code(value - 256, 7);
    else code(0xc0 + value - 280, 8);
  };
  put(1, 1);
  put(1, 2);
  for (let at = 0; at < bytes.length;) {
    const byte = bytes[at]!;
    let run = 1;
    while (at + run < bytes.length && bytes[at + run] === byte) run += 1;
    at += run;
    symbol(byte);
    run -= 1;
    while (run >= 3) {
      const length = run >= 258 ? 258 : Math.min(10, run);
      symbol(length === 258 ? 285 : 254 + length);
      code(0, 5);
      run -= length;
    }
    while (run > 0) {
      symbol(byte);
      run -= 1;
    }
  }
  symbol(256);
  if (count) put(0, 8 - count);
  return Uint8Array.from([...out, ...word(adler32(bytes))]);
}

function chunk(name: string, data: Uint8Array) {
  const body = Uint8Array.from([...name].map(letter => letter.charCodeAt(0)).concat([...data]));
  return [...word(data.length), ...body, ...word(crc32(body))];
}

/** Ảnh PNG xám 8 bit. */
export function encodePng({ pixels, columns, rows }: { pixels: Uint8Array; columns: number; rows: number }) {
  const lines = new Uint8Array((columns + 1) * rows);
  for (let row = 0; row < rows; row += 1) lines.set(pixels.subarray(row * columns, (row + 1) * columns), row * (columns + 1) + 1);
  return Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk("IHDR", Uint8Array.from([...word(columns), ...word(rows), 8, 0, 0, 0, 0])),
    ...chunk("IDAT", deflate(lines)), ...chunk("IEND", new Uint8Array()),
  ]);
}

const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function toBase64(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = bytes.subarray(i, i + 3);
    const value = (a! << 16) | (b << 8) | c;
    text += letters[value >>> 18]! + letters[(value >>> 12) & 63]! +
      (i + 1 < bytes.length ? letters[(value >>> 6) & 63]! : "=") + (i + 2 < bytes.length ? letters[value & 63]! : "=");
  }
  return text;
}
