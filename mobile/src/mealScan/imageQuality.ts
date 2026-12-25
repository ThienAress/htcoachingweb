import { decode } from "jpeg-js";

type Metrics = { light: number; contrast: number; sharpness: number };
type Quality = { blocked?: string; warnings: string[] };

// Cùng độ chói, phương sai Laplace và ngưỡng với mealScan.imageQuality.js trên web.
const round = (value: number) => Math.round(value * 100) / 100;

export function measureJpeg(bytes: Uint8Array): Metrics {
  const { width, height, data } = decode(bytes, {
    useTArray: true, maxMemoryUsageInMB: 8, maxResolutionInMP: 0.1, tolerantDecoding: false,
  });
  const pixels = new Float32Array(width * height);
  let sum = 0;
  for (let i = 0; i < pixels.length; i++) {
    const offset = i * 4;
    const light = 0.2126 * data[offset]! + 0.7152 * data[offset + 1]! + 0.0722 * data[offset + 2]!;
    pixels[i] = light;
    sum += light;
  }
  const mean = sum / pixels.length;
  const deviation = pixels.reduce((total, value) => total + (value - mean) ** 2, 0);
  let edges = 0;
  let squares = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const edge = 4 * pixels[i]! - pixels[i - 1]! - pixels[i + 1]! - pixels[i - width]! - pixels[i + width]!;
      edges += edge;
      squares += edge ** 2;
      count++;
    }
  }
  return {
    light: round(mean),
    contrast: round(Math.sqrt(deviation / pixels.length)),
    sharpness: count ? round(squares / count - (edges / count) ** 2) : 0,
  };
}

export function assess(width: number, height: number, metrics: Metrics): Quality {
  const warnings = [];
  if (Math.min(width, height) < 320) return { blocked: "Ảnh quá nhỏ. Hãy chọn ảnh có mỗi cạnh từ 320 điểm ảnh.", warnings: [] };
  if (metrics.light <= 12) return { blocked: "Ảnh quá tối. Hãy chụp lại ở nơi đủ sáng.", warnings: [] };
  if (metrics.light >= 248) return { blocked: "Ảnh quá sáng. Hãy tránh ánh sáng chiếu trực tiếp.", warnings: [] };
  if (metrics.light < 42) warnings.push("Ảnh hơi tối.");
  if (metrics.light > 238) warnings.push("Ảnh hơi sáng.");
  if (metrics.contrast < 16) warnings.push("Ảnh ít tương phản.");
  if (metrics.sharpness < 55) warnings.push("Ảnh có thể bị mờ.");
  return { warnings };
}
