export const shell = {
  overview: "Tổng quan", unknown: "Không tìm thấy màn này.", pending: "Chưa dựng",
  start: "Bắt đầu luồng", copy: "Sao chép", copied: "Đã sao chép",
  manual: "Hãy chọn địa chỉ để sao chép.", state: "Trạng thái", panel: "Bảng điều khiển",
  reset: "Đặt lại dữ liệu", close: "Đóng", later: "Màn này có ở bản thử sau.",
  settings: "Trong bản thử, bạn có thể đổi quyền camera ở bảng điều khiển.",
  dark: "Tối", android: "Android", tx2: "Chữ 200%", address: "Địa chỉ màn",
};

export const controls = {
  online: ["Mạng", "Mất mạng", "Có mạng"],
  signedIn: ["Phiên đăng nhập", "Hết hạn", "Còn hiệu lực"],
  permission: ["Quyền camera", "Chưa hỏi", "Đã cho", "Đã từ chối"],
  camera: ["Máy có camera", "Không", "Có"],
  quality: ["Ảnh vừa chụp", "Bình thường", "Quá lớn", "Sai định dạng"],
  dark: ["Giao diện", "Sáng", "Tối"],
  android: ["Thiết bị", "iPhone", "Android"],
  tx2: ["Cỡ chữ", "Thường", "200%"],
  loginResult: ["Kết quả đăng nhập", "Thành công", "Hủy", "Lỗi mạng", "Apple chưa liên kết", "Tài khoản HLV"],
};

export const welcomeCopy = {
  title: "Chụp bữa ăn, gửi HLV, xem nhận xét",
  help: "Dành cho khách đang có gói coaching tại HTCOACHING.",
  legal: "Khi tiếp tục, bạn đồng ý với", terms: "Điều khoản", and: "và", policy: "Chính sách quyền riêng tư",
  busy: "Đang đăng nhập…", error: "Chưa kết nối được",
  retry: "Kiểm tra Wi-Fi hoặc dữ liệu di động rồi bấm lại.",
  cancelled: "Bạn đã hủy đăng nhập. Chọn Google hoặc Apple để tiếp tục.",
  unlinked: "Chưa tìm thấy tài khoản của bạn",
  apple: "Tài khoản Apple này chưa gắn với tài khoản HTCOACHING nào. Nếu bạn vẫn đăng nhập web bằng Google, hãy dùng Google để vào đúng tài khoản.",
  another: "Dùng tài khoản Apple khác",
  create: "Chưa có tài khoản? Tiếp tục với Google để tạo, giống trên web.",
  staff: "Tài khoản này làm việc trên web",
  web: "App dành cho khách hàng. HLV và quản trị viên tiếp tục dùng bản web HTCOACHING trên máy tính.",
  open: "Mở bản web", logout: "Đăng xuất",
};

export const consentCopy = {
  title: "Trước khi bắt đầu",
  help: "Chọn những gì bạn cho phép. Đổi lại được bất cứ lúc nào trong Tôi › Quyền riêng tư.",
  share: "Gửi ảnh bữa ăn và ghi chú cho HLV", required: "Bắt buộc",
  shareHelp: "Chỉ HLV phụ trách bạn xem được. Cần mục này để chụp và gửi bữa ăn.",
  reminders: "Nhắc chụp bữa ăn qua thông báo", optional: "Tùy chọn",
  remindersHelp: "Nhắc vào giờ ăn nếu bạn chưa gửi ảnh. Tắt được bất cứ lúc nào.",
  policy: "Đọc chính sách quyền riêng tư", accept: "Đồng ý và tiếp tục",
  disabled: "Đồng ý mục bắt buộc để tiếp tục.",
  withdrawn: "Cần đồng ý để gửi bữa ăn",
  reason: "Bạn đã rút đồng ý “Gửi ảnh bữa ăn và ghi chú cho HLV”. Bật lại để chụp và gửi bữa ăn mới.",
  restore: "Bật lại và chụp",
};

export const meals = ["Sáng", "Trưa", "Tối", "Phụ"];
export const mealName = index => "Bữa " + meals[index].toLowerCase();
export const sampleNote = "Ăn ở quán, phần cơm nhiều hơn mọi ngày";
export const copy = {
  date: "Thứ Hai, 15/12", updated: "Cập nhật lúc 07:42", today: "Hôm nay",
  navigation: "Điều hướng chính", capture: "Chụp bữa ăn", unread: "Thông báo, có thông báo chưa đọc",
  loading: "Đang tải dữ liệu hôm nay", todayMeals: "Bữa ăn hôm nay", count: n => `${n} bữa`,
  commentTitle: "HLV Khoa đã nhận xét bữa sáng", comment: "Đủ chất xơ, thêm 1 quả trứng nhé.",
  quoted: "“Đủ chất xơ, thêm 1 quả trứng nhé.”", reviewed: "Đã nhận xét",
  breakfastNote: "HLV: Đủ chất xơ, thêm 1 quả trứng nhé.", avatar: "K",
  error: "Chưa tải được dữ liệu hôm nay",
  errorHelp: "Có thể mạng đang chập chờn. Bấm Thử lại sau vài giây. Ảnh bạn chụp vẫn gửi bình thường.",
  retry: "Thử lại", view: "Xem", back: "Quay lại", offline: "Đang mất mạng", online: "Đã có mạng lại",
  pendingCount: n => `${n} bữa ăn chờ gửi`, automatic: "Sẽ tự gửi khi có mạng",
  saved: name => `Đã lưu ${name.toLowerCase()} vào hàng đợi`,
  delivered: name => `Đã gửi ${name.toLowerCase()} cho HLV`,
  notes: "Ghi chú cho HLV", optional: "(không bắt buộc)", noteHelp: "HLV đọc được ghi chú này.",
  noNotes: "Không có ghi chú", hasNotes: "Có ghi chú cho HLV",
  chooseCamera: "Cho phép dùng camera", cameraOff: "Camera đang tắt",
  why: "Để chụp bữa ăn gửi HLV. Ảnh chỉ HLV phụ trách bạn xem được, không đăng lên nơi nào khác.",
  next: "Bước tiếp theo, máy sẽ hỏi quyền camera.", proceed: "Tiếp tục",
  setup: "Mở Cài đặt, chọn HTCOACHING và bật Camera, rồi quay lại app.", settings: "Mở Cài đặt",
  noCamera: "Máy này không có camera", fallback: "Bạn vẫn gửi được bữa ăn bằng ảnh có sẵn trong máy.",
  gallery: "Chọn ảnh có sẵn", choose: "Chọn ảnh", another: "Chọn ảnh khác",
  iosAsk: "“HTCOACHING” muốn dùng camera", purpose: "Để chụp bữa ăn gửi HLV.",
  allow: "Cho phép", decline: "Không cho phép", brand: "HTCOACHING",
  closeCamera: "Đóng camera", flash: "Bật đèn flash", switchCamera: "Đổi camera",
  hint: "Chụp từ trên xuống, thấy cả đĩa", shutter: "Chụp ảnh", retake: "Chụp lại",
  review: "Xem lại và gửi", meal: "Bữa ăn", photo: "Ảnh bữa ăn vừa chụp",
  sendingPhoto: "Ảnh bữa ăn đang gửi", chosenPhoto: "Ảnh bữa ăn đã chọn",
  ranges: ["trước 10:30", "10:30–14:30", "sau 17:30", "giữa các bữa"],
  suggested: "Đã chọn sẵn theo giờ chụp 12:30. Bấm để đổi.",
  placeholder: "Ví dụ: ăn ở quán, phần cơm nhiều hơn mọi ngày",
  send: "Gửi cho HLV", sendLater: "Lưu vào hàng đợi", offlineHelp: "Bữa ăn sẽ tự gửi khi có mạng.",
  progress: "Tiến độ gửi ảnh", uploading: "Đang tải ảnh lên · 64%", sending: "Đang gửi", sent: "Đã gửi",
  sendingHelp: "Nếu thoát app, ảnh sẽ gửi tiếp khi bạn mở lại.",
  large: ["Ảnh quá lớn", "Ảnh này quá lớn để gửi", "Chụp lại hoặc chọn một ảnh khác.", "Đổi ảnh để gửi."],
  format: ["Không xem trước được tệp này", "Chưa đọc được tệp này", "Chọn ảnh chụp từ camera hoặc ảnh JPG, PNG, HEIC.", "Chọn ảnh khác để gửi."],
  queue: "Hàng đợi gửi", waiting: "Chờ mạng", nextPhoto: "Chờ tới lượt", waitHelp: "Ảnh sẽ tự gửi khi có mạng. Bạn không cần làm gì thêm.",
  empty: "Không còn ảnh chờ gửi", emptyHelp: "Mọi bữa ăn đã đến tay HLV.",
  uploadingCount: n => `${n} ảnh đang gửi lần lượt.`, queueDone: n => `Đã gửi ${n} ảnh trong hàng đợi`,
  sendingMeal: name => `Đang gửi ${name.toLowerCase()}`,
  needLogin: "Cần đăng nhập lại", signIn: "Đăng nhập lại", expired: "Phiên đăng nhập đã hết hạn",
  loginHelp: "Đăng nhập lại để gửi 2 ảnh đang chờ.", remove: "Bỏ ảnh này",
  notSent: "Chưa gửi được", retries: "Đã thử gửi 3 lần nhưng chưa xong.", broken: "Ảnh bị hỏng, không đọc được.",
  draft: name => `${name} bạn đang soạn vẫn được giữ trên máy. Đăng nhập lại để gửi.`,
  awaiting: name => `${name} đang chờ gửi`, defer: "Để sau",
  resume: "Đăng nhập bằng tài khoản cũ để gửi tiếp. Ảnh và ghi chú vẫn còn.",
  google: "Tiếp tục với Google", apple: "Tiếp tục với Apple",
  notifications: "Thông báo", before: "Trước đó", breakfast: "HLV đã nhận xét bữa sáng",
  dinner: "HLV đã nhận xét bữa tối", dinnerNote: "Nước dùng khá mặn, lần sau bớt nước nhé.",
  yesterday: "Hôm qua", morning: "09:20",
};

export const compactHint = "Đã chọn sẵn theo giờ chụp 12:30.";
export const noticeCopy = {
  push: "HLV đã nhận xét bữa ăn", time: "14:05", unread: "Chưa đọc.", readAll: "Đánh dấu đã đọc",
  lunch: "HLV đã nhận xét bữa trưa", plan: "Gói huấn luyện đã được xác nhận",
  planHelp: "HLV Khoa phụ trách bạn. Ảnh bữa ăn bạn gửi sẽ đến HLV Khoa.", friday: "Thứ Sáu, 12/12",
  empty: "Chưa có thông báo", help: "Khi HLV nhận xét bữa ăn hoặc gói huấn luyện có thay đổi, bạn sẽ thấy ở đây.",
  error: "Chưa tải được thông báo", retryHelp: "Kiểm tra mạng rồi bấm Thử lại.",
};

export const historyCopy = {
  title: "Bữa ăn", loading: "Đang tải…", busy: "Đang tải lịch sử bữa ăn",
  week: "Tuần này: 12 bữa đã gửi", today: "Hôm nay · 15/12", yesterday: "Hôm qua · 14/12",
  saturday: "Thứ Bảy · 13/12", sundayDate: "Chủ Nhật, 14/12", saturdayDate: "Thứ Bảy, 13/12",
  empty: "Chưa có bữa nào", first: "Chưa có bữa ăn nào",
  firstHelp: "Bữa ăn bạn gửi sẽ hiện ở đây, kèm nhận xét của HLV.", capture: "Chụp bữa đầu tiên",
  stale: "Chưa cập nhật được", error: "Chưa tải được lịch sử bữa ăn",
  errorHelp: "Bữa ăn đã gửi không bị mất. Kiểm tra mạng rồi bấm Thử lại.",
  missing: "Ảnh chưa tải về máy", later: "Ảnh sẽ tải khi có mạng",
  summary: text => `HLV: ${text}`, snackSummary: "Bữa phụ ổn, giữ như vậy.",
};

export const detailCopy = {
  loading: "Đang tải ảnh…", reload: "Đang tải lại ảnh…", zoom: "Phóng to",
  photo: name => `Ảnh ${name.toLowerCase()} đã gửi`,
  note: "Ghi chú của bạn", coach: "HLV Khoa", review: "Nhận xét của HLV",
  waiting: "HLV chưa nhận xét", help: "Bạn sẽ nhận thông báo khi HLV nhận xét bữa này.",
  lunch: "Đĩa cân đối, đủ đạm. Lần sau thêm rau xanh và bớt nửa phần cơm nhé.",
  dinner: "Nước dùng khá mặn, lần sau bớt nước nhé. Phần thịt vừa đủ.",
  snack: "Bữa phụ ổn, giữ như vậy trước các buổi tập.", snackNote: "Ăn trước buổi tập",
  saturday: "Tốt, giữ lượng cơm như hôm nay.",
  reviewedAt: (day, time) => `${day}, ${time}`,
};

export const android = {
  purpose: "Để chụp bữa ăn gửi HLV. Ảnh chỉ HLV phụ trách bạn xem được.",
  ask: "chụp ảnh và quay video?", allow: "Trong khi dùng ứng dụng", once: "Chỉ lần này",
  snack: "giữa bữa", placeholder: "Ví dụ: ăn ở quán, nhiều cơm hơn",
};
