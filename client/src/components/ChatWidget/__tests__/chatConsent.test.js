import { describe, expect, it, vi } from "vitest";

import { readChatConsent, saveChatConsent } from "../chatConsent";

const createStorage = () => {
  const values = new Map();
  return {
    getItem: vi.fn((key) => values.get(key) ?? null),
    setItem: vi.fn((key, value) => values.set(key, value)),
    removeItem: vi.fn((key) => values.delete(key)),
  };
};

describe("chat consent storage", () => {
  it("asks until the person has agreed on this browser", () => {
    const storage = createStorage();
    expect(readChatConsent("account-a", storage)).toBe(false);

    saveChatConsent("account-a", true, storage);
    expect(readChatConsent("account-a", storage)).toBe(true);
  });

  it("keeps each account and the guest separate", () => {
    const storage = createStorage();
    saveChatConsent(null, true, storage);

    expect(readChatConsent(null, storage)).toBe(true);
    expect(readChatConsent("account-a", storage)).toBe(false);

    saveChatConsent("account-a", true, storage);
    expect(readChatConsent("account-b", storage)).toBe(false);
  });

  it("forgets the choice after withdrawal", () => {
    const storage = createStorage();
    saveChatConsent("account-a", true, storage);
    saveChatConsent("account-a", false, storage);

    expect(readChatConsent("account-a", storage)).toBe(false);
  });

  it("treats blocked storage as not agreed instead of throwing", () => {
    const blocked = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
      removeItem: () => { throw new Error("blocked"); },
    };

    expect(readChatConsent("account-a", blocked)).toBe(false);
    expect(() => saveChatConsent("account-a", true, blocked)).not.toThrow();
  });
});
