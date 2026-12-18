import { randomUUID } from "node:crypto";
import { MealQueue } from "../src/meals/queue";
import type { Job } from "../src/meals/storage";

export function testQueue() {
  const rows = new Map<string, Job>();
  return new MealQueue({
    connect: owner => [...rows.values()].filter(row => row.ownerUserId === owner),
    put: job => { rows.set(job.id, job); },
    remove: job => { rows.delete(job.id); },
    uri: () => "file:///documents/meal.jpg",
    prune: jest.fn(),
    erase: () => rows.clear(),
  }, randomUUID);
}

jest.mock("../src/meals/localQueue", () => ({ createLocalQueue: () => jest.requireActual("./mealDevice").testQueue() }));
jest.mock("@react-native-community/netinfo", () => ({
  addEventListener: () => () => {},
}));
jest.mock("expo-device", () => ({ isDevice: false }));
jest.mock("expo-notifications", () => ({
  getPermissionsAsync: async () => ({ granted: false, canAskAgain: true }),
  getLastNotificationResponse: () => null,
  addNotificationResponseReceivedListener: () => ({ remove: jest.fn() }),
}));
jest.mock("expo-image", () => ({ Image: jest.requireActual("react-native").Image }));
jest.mock("expo-crypto", () => ({ randomUUID: () => jest.requireActual("node:crypto").randomUUID() }));
jest.mock("../src/meals/pickPhoto", () => ({
  pickPhoto: jest.fn(async () => "file:///picked.jpg"), removeTemporary: jest.fn(),
}));
