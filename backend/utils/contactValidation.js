const EMAIL_REGEX = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;

export const validateContactSubmission = (payload) => {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return { valid: false, message: "Please provide valid contact details." };
    }

    const requiredFields = ["name", "email", "topic", "message"];

    for (const field of requiredFields) {
        if (typeof payload[field] !== "string" || !payload[field].trim()) {
            return {
                valid: false,
                message: "Please provide your name, email, enquiry type and message."
            };
        }
    }

    if (payload.phone !== undefined && payload.phone !== null &&
        typeof payload.phone !== "string") {
        return { valid: false, message: "Phone number must be text." };
    }

    const data = {
        name: payload.name.trim(),
        email: payload.email.trim().toLowerCase(),
        phone: typeof payload.phone === "string" ? payload.phone.trim() : "",
        topic: payload.topic.trim(),
        message: payload.message.trim()
    };

    if (data.name.length < 2 || data.name.length > 100) {
        return { valid: false, message: "Name must contain 2–100 characters." };
    }

    if (data.email.length > 254 || !EMAIL_REGEX.test(data.email)) {
        return { valid: false, message: "Please provide a valid email address." };
    }

    if (data.phone.length > 20) {
        return { valid: false, message: "Phone number cannot exceed 20 characters." };
    }

    if (data.topic.length > 100) {
        return { valid: false, message: "Enquiry type cannot exceed 100 characters." };
    }

    if (data.message.length < 10) {
        return { valid: false, message: "Message must be at least 10 characters long." };
    }

    if (data.message.length > 2000) {
        return { valid: false, message: "Message cannot exceed 2000 characters." };
    }

    return { valid: true, data };
};
