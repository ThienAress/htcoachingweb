import NetInfo from "@react-native-community/netinfo";
import { act, renderHook } from "@testing-library/react-native";
import { recheckDelay, useOffline } from "../../src/ui/useOffline";

jest.mock("@react-native-community/netinfo", () => ({ addEventListener: jest.fn() }));

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

async function listen() {
  const stop = jest.fn();
  let send = (_: object) => {};
  jest.mocked(NetInfo.addEventListener).mockImplementation(listener => {
    send = state => listener(state as Parameters<typeof listener>[0]);
    return stop;
  });
  const hook = await renderHook(() => useOffline());
  return {
    hook, stop,
    network: (isConnected: boolean, isInternetReachable: boolean | null) =>
      act(async () => send({ isConnected, isInternetReachable })),
    wait: (time: number) => act(async () => { jest.advanceTimersByTime(time); }),
  };
}

it("mất sóng thì báo ngay, có lại thì thôi báo", async () => {
  const { hook, network } = await listen();
  await network(false, false);
  expect(hook.result.current).toBe(true);
  await network(true, null);
  expect(hook.result.current).toBe(false);
});

it("dò mạng hỏng một lần thì chưa báo, hỏng tiếp mới báo", async () => {
  const { hook, network, wait } = await listen();
  await network(true, false);
  await wait(recheckDelay - 1);
  expect(hook.result.current).toBe(false);
  await network(true, true);
  await wait(recheckDelay);
  expect(hook.result.current).toBe(false);

  await network(true, false);
  await wait(recheckDelay);
  expect(hook.result.current).toBe(true);
});

it("rời màn thì ngừng nghe và bỏ lượt chờ", async () => {
  const { hook, network, stop } = await listen();
  const start = jest.spyOn(globalThis, "setTimeout");
  const clear = jest.spyOn(globalThis, "clearTimeout");
  await network(true, false);
  const waiting = start.mock.calls.findIndex(([, delay]) => delay === recheckDelay);
  expect(waiting).toBeGreaterThanOrEqual(0);
  await hook.unmount();
  expect(stop).toHaveBeenCalledTimes(1);
  expect(clear).toHaveBeenCalledWith(start.mock.results[waiting]!.value);
});
