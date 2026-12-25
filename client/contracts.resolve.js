import { fileURLToPath } from "node:url";

// CI web chỉ cài phụ thuộc client. Vite và Vitest cùng dùng mã nguồn và một bản Zod.
export const resolveContracts = {
  alias: {
    "@htcoaching/contracts": fileURLToPath(new URL("../packages/contracts/src/index.ts", import.meta.url)),
  },
  dedupe: ["zod"],
};
