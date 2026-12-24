import multer from "multer";
import { MAX_COACHING_VIDEO_SIZE, videoFileFilter } from "../../middlewares/coachingUpload.js";
import { createCoachingVideoStorage } from "../../services/coachingPrivateMedia.service.js";

/** Tệp đi thẳng tới kho, không nằm trong bộ nhớ máy chủ. Lỗi 400 của kho nghĩa là tệp không phải video. */
export function videoReceiver({ authenticated, code }) {
  const read = multer({
    storage: createCoachingVideoStorage({ authenticated }),
    fileFilter: (req, file, done) => videoFileFilter(req, file, (error, accepted) => done(null, !error && accepted)),
    limits: { fileSize: MAX_COACHING_VIDEO_SIZE, files: 1, fields: 0, parts: 2 },
  }).single("video");
  const invalid = () => Object.assign(new Error(), { status: 400, code });
  return (req, res) => new Promise((resolve, reject) => {
    read(req, res, error => {
      if (error) return reject(error instanceof multer.MulterError || error.http_code === 400 ? invalid() : error);
      return req.file ? resolve(req.file) : reject(invalid());
    });
  });
}
