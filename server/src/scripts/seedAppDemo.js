import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { safeLog } from "../utils/safeLogger.js";
import User from "../models/User.js";
import Order from "../models/Order.js";
import WorkoutPlan from "../models/WorkoutPlan.js";

// Chỉ chấp nhận một máy, một DB demo và tùy chọn tên replica set của MongoMemoryReplSet.
const localDemo = /^mongodb:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::([1-9]\d{0,4}))?\/(ht_app_demo(?:_[a-z0-9]{1,24})?)(?:\?replicaSet=([a-zA-Z0-9_-]{1,64}))?$/;
class DemoError extends Error {}

export function localDemoUri(input) {
  const match = typeof input === "string" && localDemo.exec(input);
  if (!match || Number(match[2]) > 65535) {
    throw new DemoError("Cần URI MongoDB cục bộ cho cơ sở dữ liệu ht_app_demo riêng.");
  }
  const [, host, port = "27017", database, replicaSet] = match;
  const address = host === "localhost" ? "127.0.0.1" : host;
  return "mongodb://" + address + ":" + port + "/" + database +
    (replicaSet ? "?replicaSet=" + replicaSet : "");
}

const customer = {
  _id: "00000000000000000000da01", role: "user",
  name: "Khách tập thử", email: "app.customer@example.invalid",
};
const coach = {
  _id: "00000000000000000000da02", role: "trainer",
  name: "HLV tập thử", email: "app.coach@example.invalid",
};
const order = {
  _id: "00000000000000000000da03", userId: customer._id, trainerId: coach._id,
};
const plan = {
  _id: "00000000000000000000da04", clientId: customer._id, trainerId: coach._id,
};

async function createDemo(connection) {
  const Users = connection.model(User.modelName, User.schema);
  const Orders = connection.model(Order.modelName, Order.schema);
  const Plans = connection.model(WorkoutPlan.modelName, WorkoutPlan.schema);

  const collections = await connection.db.listCollections({}, { nameOnly: true }).toArray();
  return connection.transaction(async (session) => {
    const members = await Users.countDocuments({}).limit(3).session(session);
    if (members === 2 &&
        await Users.exists(customer).session(session) &&
        await Users.exists(coach).session(session) &&
        await Orders.exists(order).session(session) &&
        await Plans.exists(plan).session(session)) {
      return { created: false };
    }
    if (members || collections.length) {
      throw new DemoError("Đích có dữ liệu khác hoặc bộ demo chưa đầy đủ. Hãy dùng DB demo trống.");
    }

    const now = new Date();
    await Users.create([customer, coach], { session, ordered: true });
    await Orders.create([{
      ...order, name: customer.name, email: customer.email, package: "PT",
      sessions: 5, totalSessions: 5, status: "approved", approvedAt: now,
    }], { session });
    await Plans.create([{
      ...plan, clientName: customer.name, planDate: now, status: "published",
      title: "Buổi làm quen", trainerNote: "Thực hiện chậm và nghỉ giữa các hiệp.",
      sections: [{
        name: "Toàn thân",
        exercises: [
          { name: "Bodyweight Squat", sets: "2", reps: "8", tempo: "3-1-1" },
          { name: "Wall Push-Up", sets: "2", reps: "6" },
        ],
      }],
    }], { session });
    return { created: true };
  });
}

export async function seedAppDemo(input) {
  const uri = localDemoUri(input);
  const connection = mongoose.createConnection();
  try {
    // Khóa vào đúng nút loopback, kể cả khi replica set quảng bá các nút khác.
    await connection.openUri(uri, {
      directConnection: true, serverSelectionTimeoutMS: 5000, autoCreate: false, autoIndex: false,
    });
    return await createDemo(connection);
  } finally {
    await connection.destroy();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { created } = await seedAppDemo(process.argv.length === 3 ? process.argv[2] : undefined);
    safeLog.info("app_demo.ready", { created });
  } catch (error) {
    safeLog.warn("app_demo.rejected", error instanceof DemoError
      ? error.message
      : "Tạo dữ liệu mẫu thất bại. Kiểm tra lại replica set cục bộ và tên DB demo.");
    process.exitCode = 1;
  }
}
