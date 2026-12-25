import { isDeepStrictEqual } from "node:util";
import mongoose from "mongoose";
import F1Intake from "../../models/F1Intake.js";
import F1Assessment from "../../models/F1Assessment.js";
import { F1Customer, assertCustomerAccess } from "./shared.js";
import { computeOverallPhysicalLevel } from "./assessment.helpers.js";

const buildOverheadSquat = (source = {}) => ({
  anterior: source?.anterior || [],
  lateral: source?.lateral || [],
  posterior: source?.posterior || [],
  anteriorNormal: source?.anteriorNormal === true,
  lateralNormal: source?.lateralNormal === true,
  posteriorNormal: source?.posteriorNormal === true,
});

const assessmentContent = (assessment) => {
  const {
    postureAssessment,
    movementAssessment,
    strengthAssessment,
    enduranceAssessment,
    cardioAssessment,
    assessorNotes,
  } = assessment.toObject();
  return JSON.parse(
    JSON.stringify(
      { postureAssessment, movementAssessment, strengthAssessment, enduranceAssessment, cardioAssessment, assessorNotes },
      (key, value) => (key === "_id" ? undefined : value),
    ),
  );
};
const sameAssessment = (saved, sent) =>
  isDeepStrictEqual(assessmentContent(saved), assessmentContent(sent));

export const createAssessment = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);

    const intake = await F1Intake.findOne({
      customerId: customer._id,
      isLatest: true,
    });

    if (!intake || intake.isDraft) {
      return res
        .status(400)
        .json({ success: false, message: "Khách hàng chưa hoàn tất khảo sát" });
    }

    if (intake.systemFlags?.testPermission === "hold_test") {
      return res.status(400).json({
        success: false,
        message: "Khách hàng đang được hoãn đánh giá, cần HLV xem xét trước",
      });
    }

    const restingHeartRate =
      intake?.bodyMetrics?.restingHeartRate !== null &&
      intake?.bodyMetrics?.restingHeartRate !== undefined
        ? Number(intake.bodyMetrics.restingHeartRate)
        : null;

    const draftAssessment = {
      postureAssessment: {
        feetAnkles: req.body?.postureAssessment?.feetAnkles || "",
        knees: req.body?.postureAssessment?.knees || "",
        lphc: req.body?.postureAssessment?.lphc || "",
        shouldersThoracic: req.body?.postureAssessment?.shouldersThoracic || "",
        headNeck: req.body?.postureAssessment?.headNeck || "",
      },
      movementAssessment: {
        overheadSquat: buildOverheadSquat(
          req.body?.movementAssessment?.overheadSquat,
        ),
      },
      strengthAssessment: req.body?.strengthAssessment || {
        upperBodyPush: {},
        upperBodyPull: {},
        lowerBody: {},
        coreStrength: {},
      },
      enduranceAssessment: req.body?.enduranceAssessment || {
        muscularEndurance: {},
        coreEndurance: {},
      },
      cardioAssessment: {
        restingHeartRate,
        cardioCapacity: req.body?.cardioAssessment?.cardioCapacity || {},
        recoveryHeartRate: req.body?.cardioAssessment?.recoveryHeartRate || {},
      },
    };

    const overallLevel = computeOverallPhysicalLevel(draftAssessment);

    const session = await mongoose.startSession();
    let assessment;
    try {
      await session.withTransaction(async () => {
        const created = await F1Assessment.create(
          [
            {
              customerId: customer._id,
              intakeId: intake._id,
              ...draftAssessment,
              overallPhysicalLevel: overallLevel,
              assessorNotes: req.body?.assessorNotes || "",
              createdBy: req.user.id,
              updatedBy: req.user.id,
            },
          ],
          { session },
        );
        assessment = created[0];
        await F1Customer.updateOne(
          { _id: customer._id },
          {
            $set: {
              status: "assessment_completed",
              lastAssessmentId: assessment._id,
            },
          },
          { session },
        );
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      assessment = await F1Assessment.findOne({ intakeId: intake._id });
      if (!assessment) throw error;
      // Gửi lặp đúng nội dung thì trả bản đã lưu. Nội dung khác thì báo để HLV mở bản cũ ra sửa, không bỏ phần vừa nhập trong im lặng.
      const sent = new F1Assessment({ ...draftAssessment, assessorNotes: req.body?.assessorNotes || "" });
      if (!sameAssessment(assessment, sent)) {
        return res.status(409).json({
          success: false,
          code: "F1_ASSESSMENT_EXISTS",
          message: "Khách này đã có đánh giá được lưu trước đó. Hãy tải lại trang để xem rồi sửa.",
        });
      }
      await F1Customer.updateOne(
        { _id: customer._id },
        {
          $set: {
            status: "assessment_completed",
            lastAssessmentId: assessment._id,
          },
        },
      );
    } finally {
      await session.endSession();
    }

    return res.status(201).json({
      success: true,
      data: assessment,
      message: "Lưu đánh giá thể chất thành công",
    });
  } catch (error) {
    return next(error);
  }
};

export const getLatestAssessment = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);

    const assessment = await F1Assessment.findOne({
      customerId: customer._id,
    }).sort({ createdAt: -1 });

    return res.json({
      success: true,
      data: assessment || null,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateAssessment = async (req, res, next) => {
  try {
    const customer = await F1Customer.findById(req.params.id);
    assertCustomerAccess(customer, req);

    const assessment = await F1Assessment.findOne({
      _id: req.params.assessmentId,
      customerId: customer._id,
    });

    if (!assessment) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy đánh giá thể chất",
      });
    }

    const intake = await F1Intake.findById(assessment.intakeId);

    const restingHeartRate =
      intake?.bodyMetrics?.restingHeartRate !== null &&
      intake?.bodyMetrics?.restingHeartRate !== undefined
        ? Number(intake.bodyMetrics.restingHeartRate)
        : null;

    assessment.postureAssessment = {
      feetAnkles: req.body?.postureAssessment?.feetAnkles || "",
      knees: req.body?.postureAssessment?.knees || "",
      lphc: req.body?.postureAssessment?.lphc || "",
      shouldersThoracic: req.body?.postureAssessment?.shouldersThoracic || "",
      headNeck: req.body?.postureAssessment?.headNeck || "",
    };

    assessment.movementAssessment = {
      overheadSquat: buildOverheadSquat(
        req.body?.movementAssessment?.overheadSquat,
      ),
    };

    assessment.strengthAssessment = req.body?.strengthAssessment || {
      upperBodyPush: {},
      upperBodyPull: {},
      lowerBody: {},
      coreStrength: {},
    };

    assessment.enduranceAssessment = req.body?.enduranceAssessment || {
      muscularEndurance: {},
      coreEndurance: {},
    };

    assessment.cardioAssessment = {
      restingHeartRate,
      cardioCapacity: req.body?.cardioAssessment?.cardioCapacity || {},
      recoveryHeartRate: req.body?.cardioAssessment?.recoveryHeartRate || {},
    };

    const overallLevel = computeOverallPhysicalLevel({
      postureAssessment: assessment.postureAssessment,
      movementAssessment: assessment.movementAssessment,
      strengthAssessment: assessment.strengthAssessment,
      enduranceAssessment: assessment.enduranceAssessment,
      cardioAssessment: assessment.cardioAssessment,
    });

    assessment.overallPhysicalLevel = overallLevel;
    assessment.assessorNotes = req.body?.assessorNotes || "";
    assessment.updatedBy = req.user.id;

    await assessment.save();
    // Làm lại khảo sát kéo khách về bước này, nên lưu lại đánh giá phải đưa khách đi tiếp. Khách đã qua bước sau thì giữ nguyên.
    await F1Customer.updateOne(
      {
        _id: customer._id,
        status: { $in: ["new", "intake_in_progress", "intake_completed"] },
      },
      {
        $set: {
          status: "assessment_completed",
          lastAssessmentId: assessment._id,
        },
      },
    );

    return res.json({
      success: true,
      data: assessment,
      message: "Cập nhật đánh giá thể chất thành công",
    });
  } catch (error) {
    return next(error);
  }
};
