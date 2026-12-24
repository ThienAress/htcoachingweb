export type Point = readonly [x: number, y: number];
export type Stroke = readonly Point[];

export const penWidth = 2.6;
const scale = 2;
export const inkColor = "#17191c";

/** Làm mềm nét ngón tay: đi qua trung điểm của từng cặp điểm, điểm gốc chỉ kéo cong. */
export function smooth(stroke: Stroke): Point[] {
  if (stroke.length < 3) return [...stroke];
  const line: Point[] = [stroke[0]!];
  let [fromX, fromY] = stroke[0]!;
  for (let i = 1; i < stroke.length - 1; i += 1) {
    const [x, y] = stroke[i]!;
    const [nextX, nextY] = stroke[i + 1]!;
    const [toX, toY] = [(x + nextX) / 2, (y + nextY) / 2];
    for (let t = 0.25; t <= 1; t += 0.25) {
      const back = 1 - t;
      line.push([back * back * fromX + 2 * back * t * x + t * t * toX, back * back * fromY + 2 * back * t * y + t * t * toY]);
    }
    [fromX, fromY] = [toX, toY];
  }
  line.push(stroke.at(-1)!);
  return line;
}

export function strokePath(stroke: Stroke) {
  const points = smooth(stroke);
  // Chấm một điểm vẫn phải thấy được nét.
  if (points.length === 1) points.push([points[0]![0] + 0.1, points[0]![1]]);
  return points.map(([x, y], index) => (index ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1)).join("");
}

/** Chạm nhầm một cái thì chưa phải chữ ký. */
export function hasInk(strokes: readonly Stroke[]) {
  let length = 0;
  for (const stroke of strokes) {
    for (let i = 1; i < stroke.length; i += 1) length += Math.hypot(stroke[i]![0] - stroke[i - 1]![0], stroke[i]![1] - stroke[i - 1]![1]);
  }
  return length >= 40;
}

/** Ảnh xám, 255 là trắng. Mỗi điểm ảnh lấy độ phủ của nét gần nhất nên viền không răng cưa. */
export function drawStrokes(strokes: readonly Stroke[], width: number, height: number) {
  const columns = Math.max(1, Math.round(width * scale));
  const rows = Math.max(1, Math.round(height * scale));
  const pixels = new Uint8Array(columns * rows).fill(255);
  const radius = penWidth * scale / 2;
  for (const stroke of strokes) {
    const line = smooth(stroke).map(([x, y]) => [x * scale, y * scale] as const);
    for (let i = 0; i < line.length; i += 1) {
      const [x1, y1] = line[Math.max(0, i - 1)]!;
      const [x2, y2] = line[i]!;
      const [dx, dy] = [x2 - x1, y2 - y1];
      const long = dx * dx + dy * dy;
      const [left, right] = [Math.max(0, Math.floor(Math.min(x1, x2) - radius - 1)), Math.min(columns - 1, Math.ceil(Math.max(x1, x2) + radius + 1))];
      const [top, bottom] = [Math.max(0, Math.floor(Math.min(y1, y2) - radius - 1)), Math.min(rows - 1, Math.ceil(Math.max(y1, y2) + radius + 1))];
      for (let y = top; y <= bottom; y += 1) {
        for (let x = left; x <= right; x += 1) {
          const along = long ? Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / long)) : 0;
          const cover = radius + 0.5 - Math.hypot(x - x1 - along * dx, y - y1 - along * dy);
          if (cover <= 0) continue;
          const index = y * columns + x;
          pixels[index] = Math.min(pixels[index]!, Math.round(255 - 232 * Math.min(1, cover)));
        }
      }
    }
  }
  return { pixels, columns, rows };
}
