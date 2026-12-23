import { sendApiError } from "../../utils/sendApiError.js";

const remap = {
  JOURNAL_EDIT_WINDOW_CLOSED: "DAY_LOCKED",
  NUTRITION_ALREADY_SUBMITTED: "DAY_LOCKED",
  MEAL_ENTRY_UPDATE_LIMIT_REACHED: "MEAL_EDIT_LIMIT_REACHED",
  COACHING_COMMENT_FORBIDDEN: "COMMENT_TARGET_NOT_FOUND",
};

const messages = {
  COACH_CLIENT_UNAVAILABLE: "Khách hàng không còn trong danh sách bạn phụ trách. Hãy tải lại danh sách.",
  F1_CUSTOMER_NOT_FOUND: "Không tìm thấy khách F1 này trong danh sách của bạn. Hãy tải lại danh sách.",
  F1_CUSTOMER_SOFT_DELETED: "Khách này đang ở mục Khách đã xóa. Hãy khôi phục trước khi tiếp tục.",
  F1_CUSTOMER_NOT_DELETED: "Khách này đã có trong danh sách. Hãy tải lại.",
  F1_RESTORE_EXPIRED: "Đã quá 7 ngày nên không khôi phục được khách này.",
  F1_QUOTA_EXCEEDED: "Bạn đã tạo đủ số khách F1 theo gói hiện tại, tính cả khách đã xóa.",
  F1_INTAKE_REQUIRED: "Cần hoàn tất khảo sát của khách trước.",
  F1_ASSESSMENT_REQUIRED: "Cần hoàn tất đánh giá thể chất của khách trước.",
  F1_ANALYSIS_CONSENT_REQUIRED: "Khách chưa đồng ý để hệ thống phân tích dữ liệu. Hãy hỏi khách rồi bật ở bước Đồng ý của khảo sát.",
  F1_ASSESSMENT_ON_HOLD: "Khách đang tạm hoãn đánh giá. Hãy xem lý do và quyết định ở hồ sơ khách trước.",
  F1_ASSESSMENT_CHANGED: "Đánh giá này vừa được sửa ở nơi khác. Hãy tải lại rồi nhập tiếp.",
  F1_ASSESSMENT_INCOMPLETE: "Mỗi mục cần ít nhất một bài test có kết quả.",
  F1_CONSENT_REQUIRED: "Khách cần đồng ý lưu dữ liệu sức khỏe thì mới hoàn tất khảo sát được.",
  AI_CONVERSATION_NOT_FOUND: "Không tìm thấy cuộc trò chuyện.",
  AI_MESSAGE_NOT_FOUND: "Không tìm thấy câu trả lời để báo cáo.",
  SAVED_MEAL_PLAN_NOT_FOUND: "Không tìm thấy thực đơn đã lưu.",
  SAVED_MEAL_PLAN_VERSION_CONFLICT: "Thực đơn này vừa được sửa hoặc bỏ lưu ở nơi khác. Hãy mở lại danh sách đã lưu.",
  SAVED_MEAL_PLAN_CONFLICT: "Thực đơn này vừa được sửa hoặc bỏ lưu ở nơi khác. Hãy mở lại danh sách đã lưu.",
  INVALID_SAVED_MEAL_PLAN_TITLE: "Vui lòng chọn tên thực đơn khác, dài tối đa 30 ký tự.",
  INVALID_SAVED_MEAL_PLAN: "Vui lòng kiểm tra lại món và khối lượng trong từng bữa.",
  MEAL_PLAN_PREFERENCES_INVALID: "Hãy kiểm tra nhóm dị ứng và ngân sách mỗi ngày.",
  MEAL_PREFERENCES_REQUIRED: "Hãy xác nhận dị ứng và kiểm tra lại mục Khác trước khi chọn món.",
  MEAL_PREFERENCES_CHANGED: "Điều kiện ăn hoặc số lượt đã thay đổi. Hãy tải lại trước khi tiếp tục.",
  MEAL_FOOD_EXCLUDED: "Một món không còn phù hợp với điều kiện ăn. Hãy chọn món khác.",
  MEAL_FOOD_COVERAGE: "Cần đủ nguồn đạm, tinh bột và chất béo để gợi ý thực đơn.",
  MEAL_PLAN_LIMIT: "Bạn đã dùng hết lượt gợi ý thực đơn. Bạn vẫn có thể tự chọn món.",
  WORKOUT_PLAN_NOT_FOUND: "Không tìm thấy giáo án. Vui lòng tải lại danh sách.",
  WORKOUT_PLAN_LOCKED: "Giáo án đã đổi trạng thái nên không sửa được phần này. Hãy tải lại để xem bản mới.",
  WORKOUT_PLAN_CHANGED: "Giáo án vừa được sửa ở nơi khác. Hãy tải lại trước khi lưu.",
  ONLINE_WORKOUT_CHANGED: "Bài tập ngày này vừa thay đổi. Hãy tải bản mới rồi thử lại.",
  ONLINE_WORKOUT_NOT_FOUND: "Ngày này không còn bài tập trực tuyến. Hãy tải lại.",
  ONLINE_WORKOUT_TAKEN: "Ngày này đã có bài tập do HLV khác giao. Hãy chọn ngày khác.",
  ONLINE_WORKOUT_EXERCISE_USED: "Khách đã tập hoặc đã gửi phản hồi cho bài vừa bỏ, nên bài đó phải giữ lại.",
  INVALID_ONLINE_WORKOUT: "Nội dung bài tập chưa hợp lệ. Vui lòng kiểm tra lại.",
  ONLINE_WORKOUT_EXERCISE_GONE: "HLV vừa bỏ hoặc đổi bài này. Hãy tải lại để xem bản mới.",
  INVALID_ONLINE_WORKOUT_VIDEO: "Video chưa hợp lệ. Vui lòng chọn một video khác, tối đa 25 MB.",
  COACHING_MEDIA_OWNERSHIP_REQUIRED: "Ngày này có video cũ chưa rõ nguồn nên chưa xóa được. Vui lòng liên hệ quản trị viên.",
  SELF_ASSESSMENT_ENTITLEMENT_REQUIRED: "Gói HT Fitness+ không còn hiệu lực nên bạn chưa làm đánh giá mới được. Kết quả cũ vẫn xem lại được.",
  SELF_ASSESSMENT_CONFLICT: "Bản đánh giá vừa được cập nhật ở nơi khác. Hãy tải lại rồi thử lại.",
  SELF_ASSESSMENT_CONSENT_REQUIRED: "Bạn cần đồng ý lưu thông tin sức khỏe để làm đánh giá.",
  SELF_ASSESSMENT_TEST_BLOCKED: "Phần sàng lọc cho thấy bạn chưa nên làm bài kiểm tra này. Hãy tải lại để xem hướng dẫn phù hợp.",
  SELF_ASSESSMENT_DRAFT_NOT_FOUND: "Bản đánh giá này đã nộp hoặc không còn. Hãy tải lại để xem kết quả.",
  SELF_ASSESSMENT_INCOMPLETE: "Bạn cần làm đủ phần sàng lọc, thông tin cá nhân và ít nhất một bài kiểm tra.",
  SELF_ASSESSMENT_INVALID_INPUT: "Có số liệu chưa hợp lệ. Vui lòng kiểm tra lại.",
  EXERCISE_NOT_FOUND: "Không tìm thấy bài tập. Vui lòng chọn lại.",
  CATALOG_REVIEW_REJECTED: "Nhận xét có nội dung chưa phù hợp. Hãy chỉnh lại rồi thử gửi.",
  CATALOG_REVIEW_NOT_FOUND: "Đánh giá của bạn đã được gỡ. Hãy tải lại danh sách.",
  SCHEDULE_NOT_EDITABLE: "Lịch này không thể thay đổi. Vui lòng tải lại.",
  SCHEDULE_CONFLICT: "Ngày hoặc khung giờ vừa có người đặt. Vui lòng chọn lại.",
  COACH_SCHEDULE_CONFLICT: "Khách đã có buổi trong ngày này, hoặc giờ này bạn đã có lịch. Hãy chọn lại.",
  SCHEDULE_NOT_FOUND: "Không tìm thấy buổi tập này. Vui lòng tải lại lịch.",
  SCHEDULE_NOT_ACTIVE: "Buổi này đã hoàn thành hoặc đã hủy. Vui lòng tải lại lịch.",
  CLIENT_EDIT_COOLDOWN: "Bạn có thể đổi lịch này một lần mỗi 24 giờ.",
  NO_ACTIVE_ORDER: "Bạn cần có gói tập đã duyệt và còn buổi để đặt lịch.",
  TRAINER_ASSIGNMENT_CHANGED: "HLV phụ trách đã thay đổi. Vui lòng tải lại lịch.",
  COACH_ASSIGNMENT_CONFLICT: "Vui lòng liên hệ HLV để kiểm tra phân công.",
  TRAINING_CHECKIN_NOT_FOUND: "Không tìm thấy buổi tập này. Vui lòng tải lại lịch sử.",
  CHECKIN_ORDER_UNAVAILABLE: "Đơn hàng chưa được xác nhận hoặc đã hết buổi tập. Vui lòng liên hệ quản trị viên.",
  CHECKIN_ORDER_FORBIDDEN: "Bạn không phụ trách gói tập này.",
  CHECKIN_EDIT_FORBIDDEN: "Bạn không có quyền sửa buổi tập này.",
  CHECKIN_REFUND_UNAVAILABLE: "Chưa thể hoàn buổi tập. Vui lòng kiểm tra lại gói.",
  CHECKIN_TIME_INVALID: "Thời gian không hợp lệ. Vui lòng chọn lại.",
  PROGRESS_ENTITLEMENT_REQUIRED: "Bạn cần có gói coaching hoặc HT Fitness+ còn hiệu lực để xem tiến trình.",
  WEEKLY_CHECKIN_ENTITLEMENT_REQUIRED: "Bạn cần có gói coaching hoặc HT Fitness+ còn hiệu lực để xem số đo.",
  INVALID_WEEK_START: "Kỳ báo cáo chưa hợp lệ. Vui lòng chọn lại tuần.",
  CHECKIN_NOT_FOUND: "Hãy lưu số đo trước khi gửi báo cáo tuần.",
  WEEKLY_CHECKIN_EDIT_WINDOW_CLOSED: "Chỉ có thể ghi kỳ hiện tại hoặc kỳ đã qua trong ba tháng gần nhất.",
  WEEKLY_CHECKIN_HISTORICAL_LOCKED: "Báo cáo của kỳ đã qua chỉ được gửi một lần.",
  STALE_WEEKLY_CHECKIN_REVISION: "Số đo vừa thay đổi. Hãy tải bản mới rồi thử lại.",
  WEEKLY_CHECKIN_CORRECTION_LIMIT_REACHED: "Bạn đã dùng lượt cập nhật duy nhất cho tuần này.",
  WEEKLY_CHECKIN_SUBMITTED: "Báo cáo tuần đã gửi. Hãy tải lại để xem lượt cập nhật còn lại.",
  WEEKLY_CHECKIN_ALREADY_SUBMITTED: "Bạn đã gửi báo cáo tuần này.",
  WEEKLY_CHECKIN_NOT_SUBMITTED: "Hãy gửi báo cáo tuần trước khi cập nhật.",
  SELF_MANAGED_WEEKLY_ACTION_FORBIDDEN: "Hãy lưu số đo cá nhân để theo dõi tiến trình.",
  EMPTY_WEEKLY_CHECKIN_CORRECTION: "Hãy thay đổi ít nhất một số đo trước khi gửi cập nhật.",
  JOURNAL_ENTITLEMENT_REQUIRED: "Bạn cần có gói tập hoặc HT Fitness+ còn hiệu lực để mở nhật ký.",
  COACHING_HABIT_ENTITLEMENT_REQUIRED: "Bạn cần có gói tập hoặc HT Fitness+ còn hiệu lực để xem thói quen.",
  COACHING_REQUIRED: "Mục này dành cho khách đang tập cùng huấn luyện viên.",
  STALE_REVISION: "Dữ liệu vừa thay đổi. Hãy tải bản mới rồi thử lại.",
  REQUEST_ID_REUSED: "Yêu cầu trước đã được xử lý. Hãy tải lại trước khi cập nhật.",
  JOURNAL_CORRECTION_LIMIT_REACHED: "Bạn đã dùng lượt cập nhật duy nhất cho ngày này.",
  EMPTY_DAILY_JOURNAL_CORRECTION: "Hãy thay đổi ít nhất một mục trước khi gửi cập nhật.",
  JOURNAL_SUBMITTED: "Nhật ký đã gửi. Hãy tải lại để xem lượt cập nhật còn lại.",
  JOURNAL_ALREADY_SUBMITTED: "Bạn đã gửi nhật ký ngày này.",
  HABIT_NOT_SCHEDULED: "Thói quen này không áp dụng cho ngày đã chọn.",
  HABIT_LIMIT_REACHED: "Mỗi ngày bạn có thể đánh dấu tối đa 20 thói quen.",
  COACHING_HABIT_NOT_FOUND: "Không tìm thấy thói quen này.",
  BODY_ASSESSMENT_INVALID: "Kỳ theo dõi hoặc số đo chưa hợp lệ. Vui lòng kiểm tra lại.",
  BODY_ASSESSMENT_STALE: "Kết quả đo vừa được sửa ở nơi khác. Hãy tải bản mới rồi thử lại.",
  BODY_ASSESSMENT_REQUEST_ID_REUSED: "Lần lưu trước đã được xử lý. Hãy tải bản mới trước khi sửa tiếp.",
  BODY_ASSESSMENT_NO_DRAFT: "Không còn bản nháp để gửi. Hãy tải bản mới rồi thử lại.",
  BODY_ASSESSMENT_REASON_REQUIRED: "Hãy ghi lý do khi sửa kết quả đã gửi cho khách.",
  BODY_ASSESSMENT_PARTIAL_CONFIRMATION_REQUIRED: "Kết quả còn thiếu số đo. Hãy xác nhận trước khi gửi cho khách.",
  WELLNESS_TARGET_VERSION_CONFLICT: "Mục tiêu vừa được cập nhật ở nơi khác. Hãy mở lại để xem bản mới.",
  COACHING_HABIT_VERSION_CONFLICT: "Thói quen vừa thay đổi. Vui lòng tải lại.",
  SELF_MANAGED_JOURNAL_ACTION_FORBIDDEN: "Hãy lưu nhật ký cá nhân để theo dõi tiến trình.",
  MEAL_EDIT_LIMIT_REACHED: "Bữa ăn này đã dùng hết lượt sửa.",
  DAY_LOCKED: "Ngày này đã gửi báo cáo hoặc đã hết hạn cập nhật.",
  MEAL_LIMIT_REACHED: "Mỗi ngày chỉ ghi được tối đa 10 bữa ăn.",
  NUTRITION_EATEN_MEAL_REQUIRED: "Hãy xác nhận ít nhất một bữa đã ăn trước khi gửi.",
  MEAL_PLAN_FOOD_NOT_FOUND: "Thực phẩm này không thuộc bữa ăn đã chọn.",
  MEAL_PLAN_ASSIGNMENT_REQUIRED: "Hãy chọn thực đơn trước khi ghi bữa ăn.",
  MEAL_PLAN_MEAL_NOT_FOUND: "Bữa ăn này không có trong thực đơn đang áp dụng.",
  BOOKING_DURATION_FIXED: "Thời lượng buổi tập do HLV quyết định. Muốn đổi thì bạn nhắn HLV nhé.",
  RECIPE_NOT_AVAILABLE: "Công thức này không còn khả dụng.",
  COMMENT_TEXT_ONLY: "Vui lòng viết nhận xét bằng văn bản và bỏ các đường liên kết.",
  COACH_MEAL_NOT_FOUND: "Không tìm thấy báo cáo bữa ăn. Vui lòng tải lại danh sách.",
  COMMENT_TARGET_NOT_FOUND: "Không tìm thấy nội dung để nhận xét.",
  COACHING_COMMENT_REQUEST_ID_REUSED: "Nhận xét trước đã được gửi. Vui lòng tải lại cuộc trao đổi.",
  STALE_COMMENT_REVISION: "Nhận xét đã thay đổi. Vui lòng tải lại.",
  MEAL_PHOTO_NOT_FOUND: "Không tìm thấy ảnh bữa ăn.",
  MEAL_PHOTO_IN_USE: "Ảnh này đã gắn với một bữa ăn khác.",
  INVALID_MEAL_PHOTO: "Ảnh chưa hợp lệ. Vui lòng chọn một ảnh khác, tối đa 5 MB.",
  INVALID_AVATAR: "Ảnh chưa hợp lệ. Vui lòng chọn một ảnh khác, tối đa 5 MB.",
  INVALID_DATE_KEY: "Ngày không hợp lệ. Vui lòng chọn lại ngày.",
  NOTIFICATION_NOT_FOUND: "Không tìm thấy thông báo.",
  STALE_NOTIFICATION_PREFERENCE: "Tuỳ chọn đã thay đổi. Vui lòng tải lại rồi thử lại.",
  EMAIL_NOTIFICATION_NOT_ELIGIBLE: "Bạn cần có gói tập còn hiệu lực và được phân công HLV để chỉnh email thông báo.",
};

export const respond = (schema, load) => async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    const data = await load(req, res);
    return res.json(schema.parse({ success: true, data }));
  } catch (error) {
    const original = error.codeName ?? error.code;
    const code = Object.hasOwn(remap, original) ? remap[original] : original;
    let status = error.statusCode ?? error.status;
    if (code === "DAY_LOCKED") status = 409;
    if (code === "COMMENT_TARGET_NOT_FOUND") status = 404;
    if (status === 503) {
      return sendApiError(res, { status, code }, req.v1Operation);
    }
    if (status >= 400 && status < 500) {
      return sendApiError(res, { status, code }, req.v1Operation, {
        fallbackMessage: Object.hasOwn(messages, code) ? messages[code] : undefined,
      });
    }
    // Không chuyển lỗi Zod/driver có thể chứa giá trị dữ liệu vào log.
    return sendApiError(res, new Error("Customer request failed"), req.v1Operation);
  }
};
