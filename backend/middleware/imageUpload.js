import multer from "multer";

// Some mobile/device file pickers report a blank or generic MIME type for a
// valid image. Controllers validate the decoded buffer with Sharp, so allow
// these labels through to that authoritative check.
const allowedTypes = new Set([
    "image/jpeg",
    "image/jpg",
    "image/pjpeg",
    "image/png",
    "image/webp",
    "application/octet-stream",
    ""
]);

const uploadProductImage = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 8
    },
    fileFilter: (req, file, callback) => {
        if (!allowedTypes.has(file.mimetype)) {
            return callback(new Error("Only JPG, PNG and WEBP images are allowed."));
        }
        callback(null, true);
    }
});

export default uploadProductImage;
