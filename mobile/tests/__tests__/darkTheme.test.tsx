import { render, screen } from "@testing-library/react-native";
import { dark, light, type } from "../../src/theme";
import { Avatar } from "../../src/ui/Avatar";
import { Sheet } from "../../src/ui/Surfaces";
import { Text } from "../../src/ui/Text";
import { Action } from "../../src/ui/controls";
import { Chip } from "../../src/ui/Inputs";
import { WeekStrip } from "../../src/ui/WeekStrip";

const mockScheme = jest.fn(() => "dark");
jest.mock("react-native/Libraries/Utilities/useColorScheme", () => ({ __esModule: true, default: () => mockScheme() }));

function luminance(hex: string) {
  const part = (at: number) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
}
function contrast(a: string, b: string) {
  const [one, two] = [luminance(a) + 0.05, luminance(b) + 0.05];
  return Math.max(one, two) / Math.min(one, two);
}

it("chữ dùng kiểu chung đổi theo nền tối và trở lại khi máy về nền sáng", async () => {
  mockScheme.mockReturnValue("dark");
  await render(<><Text style={type.body}>Nội dung</Text><Text style={type.small}>Phụ</Text>
    <Text style={[type.body, { color: "#ff5a00" }]}>Nhấn</Text></>);
  expect(screen.getByText("Nội dung")).toHaveStyle({ color: dark.text, fontSize: 15 });
  expect(screen.getByText("Phụ")).toHaveStyle({ color: dark.secondary });
  expect(screen.getByText("Nhấn")).toHaveStyle({ color: "#ff5a00" });
  mockScheme.mockReturnValue("light");
  await screen.rerender(<Text style={type.body}>Nội dung</Text>);
  expect(screen.getByText("Nội dung")).toHaveStyle({ color: light.text });
});

it("mục đang chọn vẫn tách khỏi nền tối", async () => {
  mockScheme.mockReturnValue("dark");
  await render(<>
    <Chip label="Tất cả" selected onPress={jest.fn()} />
    <WeekStrip dateKey="2026-12-23" today="2026-12-23" onChange={jest.fn()} />
    <Action label="Tính TDEE" tone="dark" onPress={jest.fn()} />
  </>);
  expect(screen.getByRole("radio", { name: "Tất cả" })).toHaveStyle({ backgroundColor: dark.picked });
  expect(screen.getByText("Tất cả")).toHaveStyle({ color: dark.onPicked });
  expect(screen.getByText("23")).toHaveStyle({ color: dark.onPicked });
  expect(screen.getByText("Tính TDEE")).toHaveStyle({ color: dark.white });
  expect(screen.getByRole("button", { name: "Tính TDEE" })).toHaveStyle({ backgroundColor: dark.stair });
});

it("nút và ảnh chữ đặt trên thẻ đen không trùng màu thẻ khi máy ở nền tối", async () => {
  mockScheme.mockReturnValue("dark");
  await render(<Sheet ink>
    <Action label="Tính TDEE" tone="dark" onPress={jest.fn()} /><Avatar name="Trần Minh Quân" onInk />
  </Sheet>);
  const panel = dark.panel;
  expect(screen.getByRole("button", { name: "Tính TDEE" }).parent).toHaveStyle({ backgroundColor: panel });
  expect(screen.getByRole("button", { name: "Tính TDEE" })).not.toHaveStyle({ backgroundColor: panel });
  expect(screen.getByText("MQ", { includeHiddenElements: true }).parent).not.toHaveStyle({ backgroundColor: panel });
});

it.each([["sáng", light], ["tối", dark]] as const)("màu chữ đủ tương phản trên nền %s", (_, c) => {
  const pairs: [string, string][] = [
    [c.text, c.bg], [c.text, c.surface], [c.text, c.muted], [c.secondary, c.bg], [c.secondary, c.surface], [c.secondary, c.muted],
    [c.onPrimary, c.primary], [c.primary, c.surface], [c.primary, c.bg], [c.primary, c.tint], [c.white, c.stair], [c.pressed, c.surface], [c.pressed, c.bg], [c.onTint, c.tint], [c.onPicked, c.picked], [c.white, c.panel], [c.onInk, c.panel],
    [c.danger, c.surface], [c.danger, c.dangerBg], [c.success, c.successBg], [c.warning, c.warningBg],
    // Ô chữ ký hợp đồng luôn nền trắng.
    [c.onPaper, c.white],
  ];
  for (const [text, back] of pairs) expect(contrast(text, back)).toBeGreaterThanOrEqual(4.5);
});

it("màn hình không dùng thẳng Text của React Native", () => {
  // Chữ dùng thẳng Text gốc sẽ giữ màu của nền sáng và chìm trên nền tối.
  const fs = jest.requireActual<typeof import("node:fs")>("node:fs");
  const path = jest.requireActual<typeof import("node:path")>("node:path");
  const root = path.join(__dirname, "../..");
  const files = ["app", "src"].flatMap(folder => fs.readdirSync(path.join(root, folder), { recursive: true, encoding: "utf8" })
    .map(name => path.join(folder, name))).filter(name => name.endsWith(".tsx") && !name.includes("__tests__") && !name.endsWith("Text.tsx"));
  const wrong = files.filter(name => /import \{[^}]*\bText\b[^}]*\} from "react-native"/.test(fs.readFileSync(path.join(root, name), "utf8")));
  expect(wrong).toEqual([]);
});
