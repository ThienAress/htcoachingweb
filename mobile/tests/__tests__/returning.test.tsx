import { act, render, screen, waitFor } from "@testing-library/react-native";
import { useQuery } from "@tanstack/react-query";
import { AppState, Text } from "react-native";
import { AuthGate, useMember } from "../../src/auth/AuthGate";
import type { Session } from "../../src/auth/session";
import { coachMember, customer, trainer } from "../coachFixtures";
import { fail, ok } from "../fixtures";

jest.mock("../../src/auth/LoginScreen", () => ({ LoginScreen: () => null }));

type Phase = "active" | "background" | "inactive";
const listeners = new Set<(state: Phase) => void>();
let clock = 0;
const realNow = Date.now;

beforeEach(() => {
  clock = 0;
  jest.spyOn(Date, "now").mockImplementation(() => realNow() + clock);
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    listeners.add(listener as never);
    return { remove: () => { listeners.delete(listener as never); } } as never;
  });
});
afterEach(() => {
  listeners.clear();
  jest.restoreAllMocks();
});

const become = (state: Phase) => act(async () => { listeners.forEach(listener => listener(state)); });
async function leave(ms: number) {
  await become("background");
  clock += ms;
  await become("active");
}
const offline = async () => { throw new TypeError("Network request failed"); };

const read = jest.fn(async (_key: string) => "x");
function Data({ name, staleTime }: { name: string; staleTime?: number }) {
  const query = useQuery({ queryKey: [name], queryFn: () => read(name), staleTime });
  return <Text>{name + " " + query.status}</Text>;
}
function Rights() {
  const { mode, clientsEnabled, f1Enabled, assistantEnabled } = useMember();
  return (
    <>
      <Text>{[mode, clientsEnabled && "khách", f1Enabled && "F1", assistantEnabled && "trợ lý"].filter(Boolean).join(", ")}</Text>
      <Data name="lịch" />
      <Data name="ít đổi" staleTime={60 * 60_000} />
      <Data name="assistant-detail" />
    </>
  );
}
const show = (session: Session) => render(<AuthGate session={session}><Rights /></AuthGate>);
const reads = (name: string) => read.mock.calls.filter(([key]) => key === name).length;
beforeEach(() => read.mockClear());

const coach = { ...trainer, clientsEnabled: true, f1Enabled: true };
const buyer = { ...customer, assistantEnabled: true };

it.each([
  ["HLV", coach, "coach, khách, F1", "coach"],
  ["HLV chỉ có mục khách", { ...coach, checkinEnabled: false }, "coach, khách, F1", undefined],
  ["khách", buyer, "customer, trợ lý", "customer"],
] as const)("mở lại app lúc mạng chập chờn, %s không bị mất mục nào cho tới khi máy chủ báo khác", async (_name, rights, all, less) => {
  const { session, capabilities } = coachMember(rights);
  await show(session);
  expect(await screen.findByText(all)).toBeTruthy();
  for (const broken of [offline, async () => fail(503, "TEMPORARY"), async () => fail(429, "RATE_LIMITED")]) {
    capabilities.mockImplementationOnce(broken as never);
    const before = capabilities.mock.calls.length;
    await leave(1_000);
    await waitFor(() => expect(capabilities.mock.calls.length).toBeGreaterThan(before));
    await act(async () => {});
    expect(screen.getByText(all)).toBeTruthy();
  }
  capabilities.mockImplementation(async () => ok({ ...rights, clientsEnabled: false, f1Enabled: false, assistantEnabled: false }));
  await leave(1_000);
  await waitFor(() => expect(screen.queryByText(all)).toBeNull());
  if (less) expect(screen.getByText(less)).toBeTruthy();
});

it("máy chủ từ chối thì vẫn ẩn ngay mục có dữ liệu khách", async () => {
  const { session, capabilities } = coachMember(coach);
  await show(session);
  expect(await screen.findByText("coach, khách, F1")).toBeTruthy();
  capabilities.mockImplementation(async () => fail(403, "FORBIDDEN"));
  await leave(1_000);
  expect(await screen.findByText("coach")).toBeTruthy();
});

it("rời app hơn một phút rồi quay lại thì tải mới dữ liệu đang mở", async () => {
  const { session } = coachMember(buyer);
  await show(session);
  expect(await screen.findByText("lịch success")).toBeTruthy();
  expect(reads("lịch")).toBe(1);
  await leave(20_000);
  await become("inactive");
  await become("active");
  expect(reads("lịch")).toBe(1);
  await leave(61_000);
  await waitFor(() => expect(reads("lịch")).toBe(2));
  // Dữ liệu còn mới và cuộc trò chuyện đang mở thì để yên.
  expect(reads("ít đổi")).toBe(1);
  expect(reads("assistant-detail")).toBe(1);
});

it("quay lại lúc chưa có mạng thì đợi nối lại được mới tải, không báo lỗi lên màn đang xem", async () => {
  jest.useFakeTimers({ doNotFake: ["Date"] });
  try {
    const { session, capabilities } = coachMember(buyer);
    await show(session);
    expect(await screen.findByText("lịch success")).toBeTruthy();
    capabilities.mockImplementationOnce(offline as never);
    await leave(61_000);
    await act(async () => { await jest.advanceTimersByTimeAsync(1_000); });
    expect(capabilities).toHaveBeenCalledTimes(2);
    expect(reads("lịch")).toBe(1);
    await act(async () => { await jest.advanceTimersByTimeAsync(20_000); });
    expect(capabilities).toHaveBeenCalledTimes(3);
    expect(reads("lịch")).toBe(2);
    await act(async () => { await jest.advanceTimersByTimeAsync(120_000); });
    expect(capabilities).toHaveBeenCalledTimes(3);
  } finally {
    jest.useRealTimers();
  }
});
