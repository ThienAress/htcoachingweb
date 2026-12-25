import {
  mongoose,
  F1Customer,
  F1_STATUSES,
  safeRegex,
  assertCustomerAccess,
  buildLifecycleSummary,
} from "./shared.js";
import { F1_SOFT_DELETE_RETENTION_DAYS } from "../../services/f1CustomerQuota.service.js";
import {
  auditContext,
  insertF1Customer,
  listDeletedF1Customers,
  restoreDeletedF1Customer,
  softDeleteF1Customer,
} from "../../services/f1Customers.service.js";
import {
  assertConversionOriginAvailable,
  normalizeConversionOriginPersistenceError,
  resolveConversionOrigin,
} from "../../services/conversionOrigin.service.js";

export const createF1Customer = async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    let customer;
    await session.withTransaction(async () => {
      const conversionOrigin = await resolveConversionOrigin({
        originBookingId: req.body.originBookingId,
        originContactMessageId: req.body.originContactMessageId,
        isAdmin: req.isAdmin,
        session,
      });
      await assertConversionOriginAvailable({
        Model: F1Customer,
        conversionOrigin,
        session,
      });
      customer = await insertF1Customer({ actor: req.user, isAdmin: req.isAdmin, session, fields: {
        fullName: req.body.fullName,
        age: req.body.age,
        gender: req.body.gender,
        occupation: req.body.occupation || "",
        phone: req.body.phone || "",
        email: (req.body.email || "").toLowerCase().trim(),
        assignedTrainerId: req.isAdmin
          ? req.body.assignedTrainerId || null
          : req.user.id,
        source: req.body.source || "manual",
        notesInternal: req.body.notesInternal || "",
        ...conversionOrigin,
      } });
    });

    return res.status(201).json({
      success: true,
      data: customer,
      message: "Tạo khách hàng F1 thành công",
    });
  } catch (error) {
    const normalizedError = normalizeConversionOriginPersistenceError(error);
    if (normalizedError?.status && normalizedError?.code) {
      return res.status(normalizedError.status).json({
        success: false,
        code: normalizedError.code,
        message: normalizedError.message,
      });
    }
    return next(normalizedError);
  } finally {
    await session.endSession();
  }
};

export const getF1Customers = async (req, res, next) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 50);
    const skip = (page - 1) * limit;
    const search = (req.query.search || "").trim();
    const status = (req.query.status || "").trim();
    const trainerId = (req.query.trainerId || "").trim();

    const filter = { softDeletedAt: null };

    if (!req.isAdmin) {
      filter.assignedTrainerId = req.user.id;
    } else if (trainerId && mongoose.Types.ObjectId.isValid(trainerId)) {
      filter.assignedTrainerId = trainerId;
    }

    if (status && F1_STATUSES.has(status)) {
      filter.status = status;
    }

    if (search) {
      const regex = new RegExp(safeRegex(search), "i");
      filter.$or = [
        { fullName: regex },
        { phone: regex },
        { email: regex },
        { code: regex },
      ];
    }

    const [total, customers] = await Promise.all([
      F1Customer.countDocuments(filter),
      F1Customer.find(filter)
        .populate("assignedTrainerId", "name email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    ]);

    return res.json({
      success: true,
      data: customers,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const getF1CustomerById = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id)
      .populate("assignedTrainerId", "name email")
      .populate("lastIntakeId")
      .populate("lastAssessmentId")
      .populate("lastAiReportId");

    assertCustomerAccess(customer, req);

    const lifecycle = await buildLifecycleSummary(customer._id);

    return res.json({
      success: true,
      data: {
        customer,
        lifecycle,
      },
    });
  } catch (error) {
    return next(error);
  }
};

export const updateF1Customer = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);

    const updates = {
      ...(req.body.fullName !== undefined && { fullName: req.body.fullName }),
      ...(req.body.age !== undefined && { age: req.body.age }),
      ...(req.body.gender !== undefined && { gender: req.body.gender }),
      ...(req.body.occupation !== undefined && {
        occupation: req.body.occupation,
      }),
      ...(req.body.phone !== undefined && { phone: req.body.phone }),
      ...(req.body.email !== undefined && {
        email: req.body.email.toLowerCase().trim(),
      }),
      ...(req.body.notesInternal !== undefined && {
        notesInternal: req.body.notesInternal,
      }),
    };

    if (req.body.assignedTrainerId !== undefined) {
      if (!req.isAdmin) {
        const error = new Error(
          "Chỉ admin mới có thể thay đổi huấn luyện viên phụ trách",
        );
        error.status = 403;
        error.code = "F1_ASSIGNMENT_ADMIN_REQUIRED";
        throw error;
      }
      updates.assignedTrainerId = req.body.assignedTrainerId || null;
    }

    Object.assign(customer, updates);
    await customer.save();

    return res.json({
      success: true,
      data: customer,
      message: "Cập nhật khách hàng F1 thành công",
    });
  } catch (error) {
    return next(error);
  }
};

export const updateF1CustomerStatus = async (req, res, next) => {
  try {
    const status = req.body.status;

    if (!F1_STATUSES.has(status)) {
      return res
        .status(400)
        .json({ success: false, message: "Trạng thái không hợp lệ" });
    }

    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);

    customer.status = status;
    await customer.save();

    return res.json({
      success: true,
      data: customer,
      message: "Cập nhật trạng thái thành công",
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteF1Customer = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);
    await softDeleteF1Customer({ customer, actor: req.user, context: auditContext(req) });
    return res.json({
      success: true,
      data: {
        _id: customer._id,
        softDeletedAt: customer.softDeletedAt,
        purgeAt: customer.purgeAt,
      },
      message: `Đã chuyển khách hàng vào mục Xóa khách hàng. Bạn có thể khôi phục trong ${F1_SOFT_DELETE_RETENTION_DAYS} ngày.`,
    });
  } catch (error) {
    return next(error);
  }
};

export const getDeletedF1Customers = async (req, res, next) => {
  try {
    const customers = await listDeletedF1Customers(req.isAdmin ? null : req.user.id);
    return res.json({ success: true, data: customers });
  } catch (error) {
    return next(error);
  }
};

export const restoreF1Customer = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req, { allowSoftDeleted: true });
    await restoreDeletedF1Customer({ customer, actor: req.user, context: auditContext(req) });
    return res.json({
      success: true,
      data: customer,
      message: "Đã khôi phục khách hàng cùng toàn bộ dữ liệu cũ",
    });
  } catch (error) {
    return next(error);
  }
};
