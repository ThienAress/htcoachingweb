import mongoose from "mongoose";
import { describe, expect, it, vi } from "vitest";
import Order from "../../models/Order.js";
import User from "../../models/User.js";
import WorkoutPlan from "../../models/WorkoutPlan.js";
import { resolveEffectiveClientCoach } from "../../services/effectiveCoach.service.js";
import { customerWorkoutPlans } from "../../services/customerWorkout.service.js";
import { localDemoUri, seedAppDemo } from "../seedAppDemo.js";

const withDemoDatabase = async (run) => {
  const url = new URL(process.env.VITEST_SHARED_MONGO_URI);
  const dbName = "ht_app_demo_" + new mongoose.Types.ObjectId().toHexString();
  url.pathname = "/" + dbName;
  const uri = localDemoUri(url.href);
  await mongoose.connect(uri, { directConnection: true, autoCreate: false, autoIndex: false });
  try {
    await run(uri);
  } finally {
    try {
      if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  }
};

describe("Dữ liệu App Review và pilot", () => {
  it("chặn mọi đích ngoài phạm vi trước khi mở kết nối", async () => {
    const connect = vi.spyOn(mongoose, "createConnection").mockImplementation(() => {
      throw new Error("Không được mở kết nối");
    });
    try {
      for (const uri of [
        undefined, "", "mongodb+srv://localhost/ht_app_demo",
        "mongodb://db.example.invalid/ht_app_demo",
        "mongodb://localhost.example.invalid/ht_app_demo",
        "mongodb://localhost@db.example.invalid/ht_app_demo",
        "mongodb://127.0.0.1,db.example.invalid/ht_app_demo",
        "mongodb://192.168.1.10:27017/ht_app_demo",
        "mongodb://[::ffff:192.0.2.1]/ht_app_demo",
        "mongodb://127.0.0.1:65536/ht_app_demo",
        "mongodb://127.0.0.1/production",
        "mongodb://127.0.0.1/ht_app_demo/../production",
        "mongodb://127.0.0.1/ht_app_demo%2Fproduction",
        "mongodb://127.0.0.1/ht_app_demo?proxyHost=db.example.invalid",
        "mongodb://127.0.0.1/ht_app_demo?replicaSet=rs0&directConnection=false",
      ]) {
        await expect(seedAppDemo(uri)).rejects.toThrow("MongoDB cục bộ");
      }
      expect(connect).not.toHaveBeenCalled();
    } finally {
      connect.mockRestore();
    }
  });

  it("cố định localhost về loopback và nhận IPv6 cục bộ", () => {
    expect(localDemoUri("mongodb://localhost/ht_app_demo")).toBe("mongodb://127.0.0.1:27017/ht_app_demo");
    const ipv6 = "mongodb://[::1]:27018/ht_app_demo_review?replicaSet=rs0";
    expect(localDemoUri(ipv6)).toBe(ipv6);
  });

  it("cấp 5 buổi, đúng HLV và giáo án, chạy lại giữ số buổi còn lại", () =>
    withDemoDatabase(async (uri) => {
      const connections = mongoose.connections.length;
      expect(await seedAppDemo(uri)).toEqual({ created: true });
      expect(mongoose.connections).toHaveLength(connections);
      const users = await User.find().select("+password +refreshToken").lean();
      expect(users).toHaveLength(2);
      for (const user of users) {
        expect(user.email).toMatch(/@example\.invalid$/);
        expect(user.password).toBeUndefined();
        expect(user.refreshToken).toBeNull();
      }
      const customer = users.find(user => user.role === "user");
      const coach = users.find(user => user.role === "trainer");
      const assigned = await resolveEffectiveClientCoach({ clientId: customer._id, env: {} });
      expect(String(assigned.trainerId)).toBe(String(coach._id));
      expect(assigned.order.sessions).toBe(5);
      const plans = await customerWorkoutPlans(customer._id, {});
      expect(plans.items).toMatchObject([{ status: "published", exerciseCount: 2, trainerName: coach.name }]);
      expect((await customerWorkoutPlans(coach._id, {})).items).toEqual([]);

      await Order.updateOne({ _id: assigned.order._id }, { $set: { sessions: 4 } });
      expect(await seedAppDemo(uri)).toEqual({ created: false });
      expect(await User.countDocuments()).toBe(2);
      expect(await WorkoutPlan.countDocuments()).toBe(1);
      expect(await Order.countDocuments()).toBe(1);
      expect((await Order.findById(assigned.order._id)).sessions).toBe(4);
    }));

  it("dừng trước khi ghi vào DB có dữ liệu khác", () =>
    withDemoDatabase(async (uri) => {
      await User.create({ name: "Dữ liệu khác", role: "user", email: "other@example.invalid" });
      await expect(seedAppDemo(uri)).rejects.toThrow("Đích có dữ liệu khác");
      expect(await User.countDocuments()).toBe(1);
      expect(await Order.countDocuments()).toBe(0);
      expect(await WorkoutPlan.countDocuments()).toBe(0);
    }));
});
