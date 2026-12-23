import { expect, it } from "vitest";
import { contactResponse, meResponse } from "@htcoaching/contracts";
import { createTestUser } from "../../../__tests__/setup.js";
import User from "../../../models/User.js";
import { customerFixture, data } from "./customerFixture.js";

const f = customerFixture();
const path = "/me/profile";
const change = body => f.send("patch", path).send(body);

it("xem và sửa từng mục của chính mình, bỏ khoảng trắng thừa và đổi luôn tên ở phiên", async () => {
  await User.updateOne({ _id: f.user.id }, { $set: { phone: "số cũ" }, $unset: { address: 1 } });
  const before = data(await f.send("get", path), contactResponse);
  expect(before).toEqual({ name: f.user.name, phone: "số cũ", address: "" });
  expect((await f.send("get", path)).headers["cache-control"]).toBe("private, no-store");
  // Số điện thoại cũ sai định dạng không chặn việc đổi tên.
  expect(data(await change({ name: "  Trần   Bình " }), contactResponse)).toEqual({ ...before, name: "Trần Bình" });
  expect(data(await change({ phone: "0912 345 678", address: " 12 Lê Lợi " }), contactResponse))
    .toEqual({ name: "Trần Bình", phone: "0912 345 678", address: "12 Lê Lợi" });
  expect(data(await change({ phone: "" }), contactResponse).phone).toBe("");
  expect(meResponse.parse((await f.send("get", "/me")).body).data.name).toBe("Trần Bình");
});

it("không nhận trường ngoài danh sách, không chạm vai trò, email hay người khác", async () => {
  const { user: other } = await createTestUser({ email: "contact-other@example.com" });
  const before = await User.findById(f.user.id).lean();
  for (const body of [
    {}, { name: " " }, { phone: "12" }, { name: "A", role: "admin" }, { email: "x@example.com" }, { name: "A", id: other.id },
    { name: { $set: "A" } }, { address: "<script>" }, { walletBalance: 1 },
  ]) expect((await change(body)).status, JSON.stringify(body)).toBe(400);
  expect((await f.send("get", path + "?id=" + other.id)).status).toBe(400);
  expect((await f.cookie("get", path)).status).toBe(401);
  expect((await f.cookie("patch", path).send({ name: "A" })).status).toBe(401);
  data(await change({ name: "Tên mới" }), contactResponse);
  const { name: _old, updatedAt: _was, ...kept } = before;
  const { name, updatedAt: _now, ...after } = await User.findById(f.user.id).lean();
  expect(name).toBe("Tên mới");
  expect(after).toEqual(kept);
  expect((await User.findById(other.id).lean()).name).toBe(other.name);
});

it("tài khoản vừa bị xóa thì báo đăng nhập lại", async () => {
  await User.deleteOne({ _id: f.user.id });
  for (const response of [await f.send("get", path), await change({ name: "A" })]) expect(response.status).toBe(401);
});
