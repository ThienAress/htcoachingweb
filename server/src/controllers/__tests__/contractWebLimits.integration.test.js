import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import request from "supertest";

vi.mock("../../utils/sendMail.js", () => ({
  sendContractMail: vi.fn().mockResolvedValue(undefined),
}));

import {
  clearCollections,
  createTestApp,
  createTestUser,
  setupTestDB,
  teardownTestDB,
  withAuth,
} from "../../__tests__/setup.js";
import contractRoutes from "../../routes/contract.routes.js";
import Contract from "../../models/Contract.js";

const SIGNATURE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mNk+M/wHwAF/gL+XgW+WQAAAABJRU5ErkJggg==";

let app;

const postAs = (path, token, body = {}) =>
  withAuth(request(app).post(path).send(body), token);

async function createFixture(status = "sent") {
  const client = await createTestUser({
    email: `contract-client-${Date.now()}@example.com`,
  });
  const trainer = await createTestUser({
    email: `contract-trainer-${Date.now()}@example.com`,
    role: "trainer",
  });
  const contract = await Contract.create({
    orderId: new mongoose.Types.ObjectId(),
    clientId: client.user._id,
    trainerId: trainer.user._id,
    trainerInfo: {
      name: trainer.user.name,
      birthYear: "1999",
      address: "TP. Hồ Chí Minh",
      phone: "0912345678",
      email: trainer.user.email,
    },
    clientInfo: {
      name: client.user.name,
      phone: "0901234567",
      email: client.user.email,
    },
    packageDetails: {
      packageName: "PT 10",
      sessions: 10,
      pricePerSession: 500000,
      totalAmount: 5000000,
      startDate: new Date("2026-08-03T00:00:00.000Z"),
      endDate: new Date("2026-09-03T00:00:00.000Z"),
    },
    customSections: [
      {
        title: "Điều khoản",
        items: ["Hai bên đồng ý thực hiện đúng hợp đồng."],
      },
    ],
    trainerSignature: SIGNATURE,
    status,
    auditTrail: [{ action: "sent" }],
  });
  return { client, trainer, contract };
}

beforeAll(async () => {
  await setupTestDB();
  app = createTestApp();
  app.use("/api/contracts", contractRoutes);
  await Contract.init();
});

afterEach(async () => {
  vi.clearAllMocks();
  await clearCollections();
});

afterAll(async () => {
  await teardownTestDB();
});

it("không đọc được tệp PDF thì khách không mất lượt tải", async () => {
  const {contract,client} = await createFixture("signed");
  const url = "/api/contracts/" + contract.id + "/client-download";
  const getPdf = () => withAuth(request(app).get(url),client.accessToken);
  const failed = await getPdf();
  const after = await Contract.findById(contract.id);
  expect(failed.status).toBe(400);
  expect(!!after.clientDownloadedAt).toBe(false);
});
it("quá 7 ngày thì không ký được, dù việc định kỳ chưa chạy", async () => {
  const {contract,client} = await createFixture("viewed");
  await Contract.collection.updateOne({_id:contract._id},{$set:{createdAt:new Date(Date.now()-7*86400000-3600000)}});
  const result = await postAs("/api/contracts/"+contract.id+"/sign",client.accessToken,{ signatureImage:SIGNATURE,acceptedTerms:true });
  const after = await Contract.findById(contract.id);
  expect([result.status, result.body.errorCode, after.status]).toEqual([409, "CONTRACT_EXPIRED", "expired"]);
});
