import { randomUUID } from "node:crypto";
import { deletionPreviewResponse, seenLossesOf } from "@htcoaching/contracts";
import { beforeEach, expect, it, vi } from "vitest";
import { createTestUser } from "../../../__tests__/setup.js";
import Checkin from "../../../models/Checkin.js";
import Contract from "../../../models/Contract.js";
import Order from "../../../models/Order.js";
import User from "../../../models/User.js";
import Wallet from "../../../models/Wallet.js";
import { recordCheckin } from "../../../services/checkin.service.js";
import { listCheckinOrders } from "../../../services/checkinQueries.service.js";
import { customerFixture, data } from "./customerFixture.js";

vi.mock("../../../utils/sendMail.js", async load => ({ ...await load(), sendCheckinMail: vi.fn() }));

const f = customerFixture();
const accepted = { confirm: true, acknowledgedLosses: true };
const remove = input => f.send("delete", "/me").send(input);
const getPreview = async () => data(await f.send("get", "/me/deletion-preview"), deletionPreviewResponse);

// Bộ dữ liệu mẫu có sẵn một gói, còn hai ca dưới tự tạo gói của mình.
beforeEach(() => Order.deleteMany({}));

it("khách đã xóa tài khoản thì gói không hiện để chọn và không bị trừ buổi nữa",async () => {
  const userId = f.user._id;
  const {user:coach} = await createTestUser({role:"trainer",email:"review-coach@example.com"});
  const actor = {id:coach.id,role:"trainer"};
  const order = await Order.create({
    userId, trainerId:coach.id, name:"Khách mẫu", email:f.user.email,
    package:"PT", sessions:3, totalSessions:3, status:"approved",
  });
  const doc = await Contract.create({
    orderId:order.id, clientId:userId, trainerId:coach.id, clientInfo:{name:"Khách mẫu"},
    packageDetails:{packageName:"PT",sessions:3,totalAmount:3000000}, status:"signed",
  });
  await Checkin.init();
  const lesson = () => recordCheckin(actor,{orderId:order.id,clientRequestId:randomUUID(),muscle:"Chân"});
  await lesson();
  const preview = await getPreview();
  expect(preview.packages[0].sessions).toBe(2);
  const result = await remove(accepted);
  expect(result.status).toBe(200);
  expect(await User.countDocuments({_id:userId})).toBe(0);
  expect((await Contract.findById(doc.id)).status).toBe("signed");
  const options = await listCheckinOrders(actor,{});
  await expect(lesson()).rejects.toMatchObject({ code: "CHECKIN_ORDER_UNAVAILABLE" });
  const left = (await Order.findById(order.id)).sessions;
  // Lượt tập cũ đã xóa cùng tài khoản và không có lượt mới.
  expect(await Checkin.countDocuments({ orderId: order.id })).toBe(0);
  expect(options.length).toBe(0);
  expect(left).toBe(2);
});

it("gói được duyệt sau khi xem trước thì phải xem lại quyền lợi rồi mới xóa được",async () => {
  const userId = f.user._id;
  await Wallet.create({userId,balance:50000});
  const order = await Order.create({userId, package:"PT", sessions:24, totalSessions:24, status:"pending"});
  const first = await getPreview();
  expect(first.walletBalance).toBe(50000);
  expect(first.packages).toHaveLength(0);
  await Order.updateOne({_id:order.id},{$set:{status:"approved",approvedAt:new Date()}});
  const agree = seen => remove({ ...accepted, seenLosses: seenLossesOf(seen) });
  const result = await agree(first);
  expect([result.status, result.body.code]).toEqual([409, "DELETION_LOSS_NOT_ACKNOWLEDGED"]);
  expect(await User.countDocuments({ _id: userId })).toBe(1);
  const second = await getPreview();
  expect(second.packages).toEqual([{ package: "PT", sessions: 24 }]);
  expect((await agree(second)).status).toBe(200);
  expect(await User.countDocuments({ _id: userId })).toBe(0);
});
