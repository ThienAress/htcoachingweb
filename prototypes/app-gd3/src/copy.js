export const shell = {
  overview: "Tổng quan", unknown: "Không tìm thấy màn này.", pending: "Chưa dựng",
  start: "Bắt đầu luồng", copy: "Sao chép", copied: "Đã sao chép",
  manual: "Hãy chọn địa chỉ để sao chép.", state: "Trạng thái", panel: "Bảng điều khiển",
  reset: "Đặt lại dữ liệu", close: "Đóng", later: "Màn này có ở bản thử sau.",
  settings: "Trong bản thử, bạn có thể đổi quyền camera ở bảng điều khiển.",
  dark: "Tối", android: "Android", tx2: "Chữ 200%", address: "Địa chỉ màn",
  coach: "Xem phía HLV", customer: "Xem phía khách",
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
  version: ["Phiên bản app", "Mới", "Khuyến nghị cập nhật", "Bắt buộc cập nhật"],
  deleteError: ["Xóa tài khoản", "Thành công", "Lỗi"],
  revokeError: ["Đăng xuất thiết bị", "Thành công", "Lỗi"],
  reviewError: ["Gửi nhận xét", "Thành công", "Lỗi"],
  account: ["Loại tài khoản"],
  rejectCheckin: ["Gửi check-in", "Thành công", "Máy chủ từ chối"],
  packageRoute: ["Gói của khách chưa có gói", "Chưa có gói", "Chờ xác nhận",
    "Đang phân công HLV", "Không hoạt động", "Vừa được xác nhận"],
};

export const packageCopy = {
  start: "Bắt đầu với huấn luyện viên",
  help: "Bạn chưa có gói huấn luyện. Khi có gói và được phân công HLV, bạn chụp và gửi bữa ăn cho HLV ngay tại đây.",
  view: "Xem gói huấn luyện", website: "Bạn có thể xem gói huấn luyện trên website. Bản thử chỉ mô phỏng bước này.",
  pending: "Gói huấn luyện đang chờ xác nhận", assigning: "Đang phân công huấn luyện viên",
  steps: ["Đăng ký gói huấn luyện", "HTCOACHING xác nhận gói", "Phân công HLV và mở bảng theo dõi"],
  done: "Đã xong. ", next: "Chưa tới. ", waiting: "Đang chờ",
  notify: "Bạn sẽ nhận thông báo khi gói được xác nhận.",
  camera: "Khi có HLV phụ trách, nút Chụp sẽ hiện để bạn gửi bữa ăn cho HLV.",
  inactive: "Gói huấn luyện hiện không hoạt động. Bạn vẫn xem được bữa ăn và nhận xét cũ.",
  latest: "Bữa ăn gần nhất", readOnly: "Chỉ xem", coach: "HLV Khoa phụ trách bạn",
  first: "Chụp bữa ăn đầu tiên để HLV nhận xét.", empty: "Chưa có",
  hint: "Bấm nút Chụp ở giữa thanh tab để gửi bữa ăn.", confirmed: "Gói huấn luyện đã được xác nhận",
};

export const journalCopy = {
  user: "Minh Thư", avatar: "MT", date: "Thứ Hai, 15/12 · Tự theo dõi",
  owner: provider => `Hội viên HT Fitness+ Smart · Đăng nhập bằng ${provider}`,
  share: "Lưu ảnh bữa ăn và ghi chú vào nhật ký",
  shareHelp: "Ảnh nằm trong tài khoản của bạn, không gửi cho HLV. Cần mục này để chụp và lưu bữa ăn.",
  purpose: "Để chụp và lưu bữa ăn vào nhật ký của bạn.",
  fallback: "Bạn vẫn lưu được bữa ăn bằng ảnh có sẵn trong máy.",
  review: "Xem lại và lưu", notes: "Ghi chú", save: "Lưu vào nhật ký",
  saved: "Đã lưu", done: "Đã lưu vào nhật ký.", reminder: "Nhắc chụp bữa ăn",
  week: n => `Tuần này: ${n} bữa đã lưu`,
  private: "Bữa ăn này chỉ lưu trong nhật ký của bạn.",
  oats: "Yến mạch, chuối và sữa chua", noodles: "Bún bò, ăn ít bánh",
  salad: "Salad trứng", chicken: "Cơm gà, thêm rau",
};

export const updateCopy = {
  required: "Cần cập nhật app",
  help: "Bản đang dùng đã cũ nên chưa gửi được bữa ăn. Cập nhật xong, ảnh chờ gửi vẫn còn nguyên.",
  store: "Cập nhật trên App Store", recommended: "Đã có bản mới",
  benefit: "Bản mới gửi ảnh ổn định hơn khi mạng yếu.", update: "Cập nhật",
  simulated: "Đây là bản thử. Bạn đang xem mô phỏng cập nhật app.",
};

export const profileCopy = {
  title: "Tôi", avatar: "LA", google: "Google", apple: "Apple",
  owner: provider => `Khách của HLV Khoa · Đăng nhập bằng ${provider}`,
  sessions: "Buổi tập", history: "Số buổi còn lại và lịch sử tập",
  devices: "Thiết bị đăng nhập", count: n => `${n} thiết bị`,
  privacy: "Quyền riêng tư và đồng ý", permissions: "Những gì bạn cho phép",
  notices: "Thông báo nhận xét", help: "Trợ giúp và liên hệ", terms: "Điều khoản và chính sách",
  delete: "Xóa tài khoản", version: "Phiên bản 1.0.0",
};

export const deviceCopy = {
  help: "Tài khoản của bạn đang đăng nhập ở những nơi dưới đây. Thấy nơi nào lạ thì đăng xuất nơi đó.",
  phone: "iPhone", current: "Đang dùng", here: "Máy này",
  android: "Điện thoại Android", recent: "Dùng gần nhất: hôm qua",
  desktop: "Trình duyệt trên máy tính", last: "Dùng gần nhất: 10/12",
  others: "mọi thiết bị khác", all: "Đăng xuất mọi thiết bị khác",
  hint: "Muốn đăng xuất máy này, vào Tôi › Đăng xuất.",
  error: name => `Chưa đăng xuất được ${name}`, done: name => `Đã đăng xuất ${name}`,
  failure: "Thiết bị đó vẫn đang đăng nhập. Kiểm tra mạng rồi thử lại.",
  retryAll: "Các thiết bị khác vẫn đang đăng nhập. Kiểm tra mạng rồi thử lại.",
  revoke: name => `Đăng xuất ${name}`, retry: name => `Thử lại đăng xuất ${name}`,
};

export const privacyCopy = {
  title: "Quyền riêng tư", help: "Bật hoặc tắt từng mục. Thay đổi có hiệu lực ngay.",
  enabled: "Đồng ý ngày 01/12. Cần mục này để gửi bữa ăn.",
  today: "Đồng ý ngày 15/12. Cần mục này để gửi bữa ăn.",
  off: "Đang tắt", on: "Đang bật",
  info: "Rút đồng ý không xóa bữa ăn đã gửi. Muốn xóa dữ liệu, dùng Tôi › Xóa tài khoản.",
  question: "Rút đồng ý gửi ảnh bữa ăn?",
  reason: "Bạn sẽ không gửi được bữa ăn mới cho HLV. Bữa ăn đã gửi trước đây vẫn được giữ.",
  pending: "Ảnh chờ gửi sẽ bị hủy.", withdraw: "Rút đồng ý", keep: "Giữ nguyên",
};

export const deletionCopy = {
  title: "Điều gì sẽ xảy ra",
  photos: "Ảnh bữa ăn, ghi chú và nhận xét của HLV bị xóa.",
  devices: "Bạn bị đăng xuất trên mọi thiết bị.",
  plan: "Gói huấn luyện do HLV quản lý. Trao đổi với HLV trước nếu gói còn hiệu lực.",
  records: "Hợp đồng và chứng từ thanh toán được giữ riêng theo quy định.",
  warning: "Yêu cầu được xử lý trong", days: "[SỐ NGÀY]", final: "ngày và không hoàn tác được.",
  keep: "Giữ tài khoản", reauth: "Xác nhận đó là bạn", cancel: "Hủy",
  identity: provider => `Đăng nhập lại bằng tài khoản ${provider} đang dùng để tiếp tục.`,
  question: "Xóa tài khoản vĩnh viễn?",
  consequence: "Sau khi gửi yêu cầu, bạn không dùng lại được tài khoản này.",
  processing: "Đang gửi yêu cầu xóa…", wait: "Giữ app mở trong giây lát.",
  done: "Đã nhận yêu cầu xóa tài khoản",
  closed: "Bạn đã được đăng xuất trên mọi thiết bị. Dữ liệu sẽ được xóa trong", unit: "ngày.",
  error: "Chưa gửi được yêu cầu xóa",
  retry: "Tài khoản của bạn vẫn còn nguyên. Kiểm tra mạng rồi thử lại.",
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
  commentTitle: meal => `HLV Khoa đã nhận xét ${mealName(meal).toLowerCase()}`, comment: "Đủ chất xơ, thêm 1 quả trứng nhé.",
  quoted: comment => `“${comment}”`, reviewed: "Đã nhận xét",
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
  reviewed: meal => `HLV đã nhận xét ${mealName(meal).toLowerCase()}`,
  lunch: "HLV đã nhận xét bữa trưa", plan: "Gói huấn luyện đã được xác nhận",
  planHelp: "HLV Khoa phụ trách bạn. Ảnh bữa ăn bạn gửi sẽ đến HLV Khoa.", friday: "Thứ Sáu, 12/12",
  empty: "Chưa có thông báo", help: "Khi HLV nhận xét bữa ăn hoặc gói huấn luyện có thay đổi, bạn sẽ thấy ở đây.",
  error: "Chưa tải được thông báo", retryHelp: "Kiểm tra mạng rồi bấm Thử lại.",
};

export const historyCopy = {
  title: "Bữa ăn", loading: "Đang tải…", busy: "Đang tải lịch sử bữa ăn",
  week: n => `Tuần này: ${n} bữa đã gửi`, today: "Hôm nay · 15/12", yesterday: "Hôm qua · 14/12",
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

export const webCopy = {
  workspace: "Khu làm việc HLV", area: "Khu HLV", title: "Bữa ăn của khách",
  groups: ["Quản lý khách hàng", "Nghiệp vụ huấn luyện", "Tài nguyên chuyên môn", "Tăng trưởng khách hàng"],
  customers: "Khách hàng của tôi", health: "Theo dõi sức khỏe", checkin: "Check-in khách hàng",
  remote: "Coach Online", schedule: "Lịch tập khách hàng", program: "Giáo án tập luyện",
  exercises: "Hệ thống bài tập", prospects: "Khách hàng F1",
  bell: "Thông báo, có thông báo mới", pending: "bữa chờ nhận xét", inbox: "Bữa ăn chờ nhận xét",
  incoming: (client, meal) => `${client} gửi ${mealName(meal).toLowerCase()}`, viewAll: "Xem tất cả bữa ăn",
  help: "Ảnh khách gửi từ app. Bữa chờ nhận xét có chấm cam ở góc ảnh.",
  client: "Khách", everyone: "Tất cả khách", period: "Thời gian", week: "7 ngày gần nhất",
  all: "Tất cả", waiting: "Chờ nhận xét", fresh: "Mới.",
  clients: ["Lan Phạm", "Đức Huy", "Thảo Vy", "Quốc Bảo"],
  noodles: "Bún bò gần công ty, không ăn thêm quẩy", morning: "Ăn trước buổi tập sáng",
  office: "Cơm văn phòng, đã bỏ bớt da gà", oats: "Yến mạch với chuối",
  summary: n => n ? `${n} chờ nhận xét` : "đã nhận xét hết",
  loading: "Đang tải bữa ăn của khách",
  empty: "Khi khách gửi ảnh từ app, bữa ăn hiện ở đây và bạn nhận thông báo.",
  clear: "Xóa bộ lọc", noneWaiting: "Không có bữa nào chờ nhận xét",
  noneReviewed: "Chưa có bữa nào được nhận xét",
  noNew: client => `${client} chưa gửi bữa mới trong 7 ngày gần nhất.`,
  noMatch: "Không có bữa ăn phù hợp với bộ lọc trong 7 ngày gần nhất.",
  error: "Chưa tải được bữa ăn của khách", retryHelp: "Kiểm tra mạng rồi bấm Thử lại. Nếu vẫn lỗi, tải lại trang.",
  photoError: "Chưa tải được ảnh",
};

export const reviewCopy = {
  previous: "Bữa trước", next: "Bữa chờ tiếp theo", plan: n => `Gói 12 buổi, còn ${n} buổi`,
  photo: item => `Ảnh ${mealName(item.meal).toLowerCase()} ${item.client} gửi`,
  note: "Ghi chú của khách", title: "Nhận xét của bạn", quick: "Chèn câu nhanh",
  phrases: ["Đủ đạm", "Thêm rau", "Bớt tinh bột"], label: "Nội dung nhận xét",
  help: "Câu nhanh được chèn vào cuối nội dung.", send: "Gửi nhận xét",
  privacy: "Khách nhận thông báo “HLV đã nhận xét bữa ăn”. Nội dung chỉ hiện khi khách mở app.",
  others: client => `Bữa khác hôm nay của ${client}`, you: "Bạn",
  sent: client => `Đã gửi cho ${client}`, delivered: "Khách vừa nhận thông báo trên app.",
  error: "Chưa gửi được nhận xét", retry: "Gửi lại",
  retryHelp: "Nội dung bạn viết vẫn còn. Kiểm tra mạng rồi bấm Gửi lại.",
};
