import { expect, it, vi } from "vitest";
import { aiMemoryResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import { AI_MEMORY_VALUES } from "../../../constants/aiMemory.js";
import AiMemory from "../../../models/AiMemory.js";
import AiMemoryPreference from "../../../models/AiMemoryPreference.js";
import { getAiMemoryContext } from "../../../services/aiMemory.service.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const url = "/ai-memories/me";
const state = async response => data(await response, aiMemoryResponse);
const allow = (enabled, send = f.send) => send("put", url).send({ enabled });
const save = (kind, value, send = f.send) => send("put", url + "/" + kind).send({ value });

it("mặc định tắt, chặn cookie, trường thừa, cờ trợ lý tắt và vai trò khác", async () => {
  vi.stubEnv("APP_AI_CHAT_ENABLED", "true");
  await f.checkRoutes([
    ["get", url], ["put", url], ["delete", url], ["put", url + "/fitness_goal"], ["delete", url + "/fitness_goal"],
  ]);
  expect(await state(f.send("get", url))).toEqual({ enabled: false, entries: [] });
  expect((await save("fitness_goal", "fat_loss")).body).toMatchObject({ code: "AI_MEMORY_DISABLED" });
  for (const body of [{}, { enabled: "true" }, { enabled: true, userId: f.trainer.id }]) {
    expect((await f.send("put", url).send(body)).status).toBe(400);
  }
  expect(await state(allow(true))).toEqual({ enabled: true, entries: [] });
  for (const body of [{}, { value: "đau gối" }, { value: "gym", source: "admin" }]) {
    expect((await f.send("put", url + "/training_environment").send(body)).status).toBe(400);
  }
  expect((await save("allergy", "vegan")).status).toBe(400);
  expect((await save("fitness_goal", "vegan")).body.code).toBe("AI_MEMORY_INVALID");
  expect(await AiMemory.countDocuments()).toBe(0);
  vi.stubEnv("APP_AI_CHAT_ENABLED", undefined);
  expect((await f.send("get", url)).body.code).toBe("APP_AI_CHAT_DISABLED");
  vi.stubEnv("APP_AI_CHAT_ENABLED", "true");
  await f.user.constructor.updateOne({ _id: f.user.id }, { role: "trainer" });
  expect((await f.send("get", url)).status).toBe(403);
});

it("nhận đúng mọi lựa chọn của web, mỗi loại giữ một giá trị và chat đọc được ngay", async () => {
  vi.stubEnv("APP_AI_CHAT_ENABLED", "true");
  await allow(true);
  for (const [kind, values] of Object.entries(AI_MEMORY_VALUES)) {
    for (const value of values) {
      const { entries } = await state(save(kind, value));
      expect(entries.filter(item => item.kind === kind)).toMatchObject([{ kind, value }]);
    }
  }
  expect(await getAiMemoryContext(f.user.id)).toHaveLength(Object.keys(AI_MEMORY_VALUES).length);
  const off = await state(allow(false));
  expect(off).toMatchObject({ enabled: false });
  expect(off.entries).toHaveLength(5);
  expect(await getAiMemoryContext(f.user.id)).toEqual([]);
});

it("chỉ đọc và xóa trí nhớ của chính mình, xóa hết thì tắt luôn", async () => {
  vi.stubEnv("APP_AI_CHAT_ENABLED", "true");
  const { user } = await createTestUser({ email: "another-memory@example.com" });
  const other = await f.signIn(user);
  for (const send of [f.send, other]) {
    await allow(true, send);
    await save("fitness_goal", "muscle_gain", send);
    await save("dietary_style", "vegan", send);
  }
  expect((await state(f.send("delete", url + "/dietary_style"))).entries).toMatchObject([{ kind: "fitness_goal" }]);
  expect((await state(f.send("delete", url + "/dietary_style"))).entries).toHaveLength(1);
  expect(await state(f.send("delete", url))).toEqual({ enabled: false, entries: [] });
  expect(await AiMemory.countDocuments({ userId: f.user.id })).toBe(0);
  expect(await AiMemoryPreference.countDocuments({ userId: f.user.id })).toBe(0);
  const kept = await state(other("get", url));
  expect(kept.enabled).toBe(true);
  expect(kept.entries).toHaveLength(2);
});
