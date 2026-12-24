import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, BackHandler, StyleSheet, Text } from "react-native";
import { ok, profile, settings, tokens } from "../../../tests/fixtures";
import { customer } from "../../../tests/coachFixtures";
import { restoreViewport, screenWidths, setViewport } from "../../../tests/viewports";
import { createClient } from "../../api/client";
import { AuthGate } from "../../auth/AuthGate";
import { Session } from "../../auth/session";
import { IntroScreen } from "../IntroScreen";
import { introSeen, markIntroSeen } from "../seen";
import { slides } from "../slides";

jest.mock("../seen", () => ({ introSeen: jest.fn(), markIntroSeen: jest.fn() }));
jest.mock("../../auth/LoginScreen", () => {
  const { createElement } = jest.requireActual("react");
  const { Text: Label } = jest.requireActual("react-native");
  return { LoginScreen: () => createElement(Label, {}, "Tiếp tục với Google") };
});

const next = () => fireEvent.press(screen.getByRole("button", { name: "Tiếp" }));
const swipe = async (x: number) => {
  const pager = screen.getByTestId("intro-pager");
  await fireEvent(pager, "scrollBeginDrag", {});
  await fireEvent.scroll(pager, { nativeEvent: { contentOffset: { x, y: 0 } } });
};

beforeEach(() => {
  setViewport(390);
  // Chuyển động chạy sau khi test đã xong; các test ở đây chỉ xét nội dung và thao tác.
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
});
afterAll(restoreViewport);

it("đi hết bốn màn bằng nút Tiếp rồi mới có nút Bắt đầu", async () => {
  const done = jest.fn();
  await render(<IntroScreen onDone={done} />);
  for (const [i, slide] of slides.entries()) {
    expect(screen.getByRole("header", { name: slide.title })).toBeVisible();
    expect(screen.getByText(slide.text)).toBeVisible();
    expect(screen.getByLabelText("Màn " + (i + 1) + " trên 4")).toBeVisible();
    // Trình đọc màn hình chỉ thấy màn đang xem, không đọc các màn chưa tới.
    expect(screen.getAllByRole("header")).toHaveLength(1);
    expect(!!screen.queryByRole("button", { name: "Bắt đầu" })).toBe(i === 3);
    expect(!!screen.queryByRole("button", { name: "Bỏ qua phần giới thiệu" })).toBe(i < 3);
    if (i < 3) await next();
  }
  expect(done).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Bắt đầu" }));
  expect(done).toHaveBeenCalledTimes(1);
});

it("vuốt sang màn kế, vuốt ngược lại, và không nhảy màn khi nút Tiếp đang cuộn", async () => {
  await render(<IntroScreen onDone={jest.fn()} />);
  await swipe(150);
  expect(screen.getByLabelText("Màn 1 trên 4")).toBeVisible();
  await swipe(780);
  expect(screen.getByLabelText("Màn 3 trên 4")).toBeVisible();
  await swipe(390);
  expect(screen.getByLabelText("Màn 2 trên 4")).toBeVisible();
  await next();
  await fireEvent.scroll(screen.getByTestId("intro-pager"), { nativeEvent: { contentOffset: { x: 400, y: 0 } } });
  expect(screen.getByLabelText("Màn 3 trên 4")).toBeVisible();
});

it("đọc tên màn mới cho trình đọc màn hình", async () => {
  const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  await render(<IntroScreen onDone={jest.fn()} />);
  expect(announce).not.toHaveBeenCalled();
  await next();
  expect(announce).toHaveBeenCalledWith("Chụp món ăn, ra ngay số kcal. " + slides[1]!.text);
  expect(announce).toHaveBeenCalledTimes(1);
});

it("nút Quay lại của Android về màn trước, ở màn đầu thì để hệ thống xử lý", async () => {
  const back: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  jest.spyOn(BackHandler, "addEventListener").mockImplementation((_name, handler) => {
    back.push(handler);
    return { remove: () => { back.splice(back.indexOf(handler), 1); } };
  });
  await render(<IntroScreen onDone={jest.fn()} />);
  expect(back).toHaveLength(0);
  await next();
  await act(async () => { back.at(-1)?.({} as Parameters<(typeof back)[number]>[0]); });
  expect(screen.getByLabelText("Màn 1 trên 4")).toBeVisible();
  expect(back).toHaveLength(0);
});

it("không nhắc khách hỏi HLV về đau hay bệnh", () => {
  expect(slides[3]!.text).toContain("Khi đau hoặc có bệnh, hãy gặp bác sĩ.");
  expect(slides.map(slide => slide.text).join(" ")).not.toMatch(/(đau|bệnh)[^.]*HLV|HLV[^.]*(đau|bệnh)/i);
});

it.each(screenWidths.flatMap(width => [[width, 1], [width, 1.3]]))("rộng %i, chữ %s: mỗi màn vừa bề ngang, nút đủ lớn", async (width, scale) => {
  setViewport(width!, scale);
  await render(<IntroScreen onDone={jest.fn()} />);
  const page = screen.getByRole("header").parent!.parent!;
  expect(StyleSheet.flatten(page.props.style).width).toBe(width);
  expect(StyleSheet.flatten(screen.getByRole("header").parent!.props.style).maxWidth).toBe(520);
  for (const name of ["Tiếp", "Bỏ qua phần giới thiệu"]) {
    expect(StyleSheet.flatten(screen.getByRole("button", { name }).props.style).minHeight).toBeGreaterThanOrEqual(48);
  }
});

describe("lần đầu mở app", () => {
  const start = (refresh: string | null) => {
    const fetchImpl = jest.fn().mockResolvedValueOnce(ok(tokens(1))).mockResolvedValueOnce(ok(profile))
      .mockResolvedValueOnce(ok(customer));
    const store = {
      read: jest.fn().mockResolvedValue(refresh), save: jest.fn().mockResolvedValue(undefined), clear: jest.fn().mockResolvedValue(undefined),
    };
    return new Session(createClient({ ...settings, fetchImpl }), store, () => "foreground");
  };

  it.each(["Bỏ qua phần giới thiệu", "Bắt đầu"])("chưa đăng nhập thì xem giới thiệu, bấm %s sang đăng nhập và nhớ đã xem", async name => {
    jest.mocked(introSeen).mockReturnValue(false);
    await render(<AuthGate session={start(null)}><Text>Trong app</Text></AuthGate>);
    expect(await screen.findByRole("header", { name: slides[0]!.title })).toBeVisible();
    expect(screen.queryByText("Tiếp tục với Google")).toBeNull();
    if (name === "Bắt đầu") for (let i = 0; i < 3; i += 1) await next();
    expect(markIntroSeen).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name }));
    expect(screen.getByText("Tiếp tục với Google")).toBeVisible();
    expect(markIntroSeen).toHaveBeenCalledTimes(1);
  });

  it("đã xem rồi thì vào thẳng đăng nhập", async () => {
    jest.mocked(introSeen).mockReturnValue(true);
    await render(<AuthGate session={start(null)}><Text>Trong app</Text></AuthGate>);
    expect(await screen.findByText("Tiếp tục với Google")).toBeVisible();
    expect(screen.queryByRole("header")).toBeNull();
  });

  it("đang đăng nhập thì vào thẳng app, không xem giới thiệu", async () => {
    jest.mocked(introSeen).mockReturnValue(false);
    await render(<AuthGate session={start("r")}><Text>Trong app</Text></AuthGate>);
    expect(await screen.findByText("Trong app")).toBeVisible();
    expect(screen.queryByText(slides[0]!.title)).toBeNull();
  });
});
