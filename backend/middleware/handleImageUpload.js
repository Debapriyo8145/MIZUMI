/**
 * Converts Multer upload failures into consistent client errors.
 * This middleware should run after authentication.
 */
export function handleImageUpload(uploadMiddleware) {
    return (req, res, next) => {
        uploadMiddleware(req, res, error => {
            if (!error) return next();

            const messages = {
                LIMIT_FILE_SIZE: "The uploaded image exceeds the file-size limit.",
                LIMIT_FILE_COUNT: "Too many images were uploaded.",
                LIMIT_UNEXPECTED_FILE: "Unexpected upload field or too many files."
            };

            return res.status(400).json({
                success: false,
                message: messages[error.code] || error.message || "Invalid image upload."
            });
        });
    };
}
