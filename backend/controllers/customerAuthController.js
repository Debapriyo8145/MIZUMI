
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import Customer from "../models/Customer.js";
import { sendVerificationEmail, sendPasswordResetEmail, validateEmailDomain } from "../config/mailer.js";
import { setCustomerAuthCookie, clearCustomerAuthCookie } from "../utils/customerAuthCookie.js";

const VERIFICATION_TTL_MS = 30 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

const createVerificationToken = () => crypto.randomBytes(32).toString("hex");

const hashVerificationToken = token =>
    crypto.createHash("sha256").update(token).digest("hex");

const getVerificationUrl = token => {
    const frontendUrl = process.env.FRONTEND_URL;

    if (!frontendUrl) {
        throw new Error("FRONTEND_URL is not configured.");
    }

    return `${frontendUrl.replace(/\/$/, "")}/verify-email.html?token=${encodeURIComponent(token)}`;
};

const getPasswordResetUrl = token => {
    const frontendUrl = process.env.FRONTEND_URL;

    if (!frontendUrl) {
        throw new Error("FRONTEND_URL is not configured.");
    }

    return `${frontendUrl.replace(/\/$/, "")}/reset-password.html?token=${encodeURIComponent(token)}`;
};

const issueVerificationEmail = async customer => {
    const rawToken = createVerificationToken();

    customer.emailVerificationTokenHash = hashVerificationToken(rawToken);
    customer.emailVerificationExpiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);
    customer.emailVerificationLastSentAt = new Date();
    customer.emailDeliveryStatus = "sending";
    customer.emailDeliveryError = undefined;
    await customer.save();

    try {
        const delivery = await sendVerificationEmail({
            to: customer.email,
            name: customer.name,
            verificationUrl: getVerificationUrl(rawToken)
        });
        customer.emailDeliveryStatus = "accepted";
        customer.emailDeliveryMessageId = delivery.messageId;
        customer.emailDeliveryAcceptedAt = new Date();
        await customer.save();
        return delivery;
    } catch (error) {
        customer.emailVerificationTokenHash = undefined;
        customer.emailVerificationExpiresAt = undefined;
        customer.emailDeliveryStatus = "failed";
        customer.emailDeliveryError = String(error.message || "Email submission failed").slice(0, 300);
        await customer.save();
        throw error;
    }
};

const getCustomerSecret = () => {
    if (!process.env.CUSTOMER_JWT_SECRET) {
        throw new Error("CUSTOMER_JWT_SECRET is not configured.");
    }

    return process.env.CUSTOMER_JWT_SECRET;
};

const setCustomerCookie = (res, customer) => {
    const token = jwt.sign(
        {
            customerId: customer._id.toString(),
            role: "customer",
            authVersion: Number(customer.authVersion || 0)
        },
        getCustomerSecret(),
        { expiresIn: "7d" }
    );

    clearCustomerAuthCookie(res);
    setCustomerAuthCookie(res, token);
};

/* -------------------- CUSTOMER REGISTRATION -------------------- */

export const registerCustomer = async (req, res) => {
    try {
        const { name, email, phone, password } = req.body || {};

        if ([name, email, phone, password].some(value => typeof value !== "string" || !value.trim())) {
            return res.status(400).json({
                success: false,
                message: "Name, email, mobile number and password are required."
            });
        }

        const cleanName = String(name).trim();
        const cleanEmail = String(email).trim().toLowerCase();
        const cleanPhone = String(phone).trim();
        const cleanPassword = String(password);

        if (cleanName.length < 2 || cleanName.length > 100) {
            return res.status(400).json({
                success: false,
                message: "Name must contain between 2 and 100 characters."
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        try {
            await validateEmailDomain(cleanEmail);
        } catch (domainError) {
            return res.status(400).json({
                success: false,
                code: domainError.code || "EMAIL_DOMAIN_INVALID",
                message: domainError.message || "Please check your email address."
            });
        }

        if (cleanPassword.length < 8 || Buffer.byteLength(cleanPassword, "utf8") > 72) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 8 characters and no more than 72 UTF-8 bytes."
            });
        }

        if (!/^\+?[0-9\s()-]{10,20}$/.test(cleanPhone)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid mobile number."
            });
        }

        const existingCustomer = await Customer.findOne({
            email: cleanEmail
        });

        if (existingCustomer) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        const hashedPassword = await bcrypt.hash(cleanPassword, 12);

        const customer = await Customer.create({
            name: cleanName,
            email: cleanEmail,
            phone: cleanPhone,
            password: hashedPassword,
            emailVerified: false
        });

        try {
            await issueVerificationEmail(customer);
        } catch (mailError) {
            console.error("Verification email delivery failed:", mailError.message);
            return res.status(503).json({
                success: false,
                accountCreated: true,
                code: mailError.code || "EMAIL_SEND_FAILED",
                message: "Your account was created, but Gmail did not accept the verification email. Check the address and correct it before requesting another link."
            });
        }

        return res.status(201).json({
            success: true,
            verificationRequired: true,
            message: "Gmail accepted the verification email for sending. Delivery to the recipient's inbox is not yet confirmed. Check your inbox and spam folder."
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        console.error("Customer registration error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to create customer account."
        });
    }
};


/* -------------------- VERIFY CUSTOMER EMAIL -------------------- */

export const verifyCustomerEmail = async (req, res) => {
    try {
        const token = String(req.body?.token || "").trim();

        if (!/^[a-f0-9]{64}$/i.test(token)) {
            return res.status(400).json({
                success: false,
                message: "This verification link is invalid or incomplete."
            });
        }

        const customer = await Customer.findOne({
            emailVerificationTokenHash: hashVerificationToken(token),
            emailVerificationExpiresAt: { $gt: new Date() },
            emailVerified: false
        }).select("+emailVerificationTokenHash +emailVerificationExpiresAt +authVersion");

        if (!customer) {
            return res.status(400).json({
                success: false,
                message: "This verification link is invalid or has expired. Request a new one."
            });
        }

        customer.emailVerified = true;
        customer.emailVerificationTokenHash = undefined;
        customer.emailVerificationExpiresAt = undefined;
        await customer.save();

        // Create the customer session immediately after successful verification.
        setCustomerCookie(res, customer);

        return res.status(200).json({
            success: true,
            message: "Your email has been verified. Signing you in...",
            customer: {
                id: customer._id,
                name: customer.name,
                email: customer.email,
                phone: customer.phone,
                addresses: customer.addresses
            }
        });
    } catch (error) {
        console.error("Customer email verification error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to verify your email address."
        });
    }
};


/* -------------------- CORRECT UNVERIFIED CUSTOMER EMAIL -------------------- */

export const updateUnverifiedCustomerEmail = async (req, res) => {
    try {
        const oldEmail = String(req.body?.oldEmail || "").trim().toLowerCase();
        const newEmail = String(req.body?.newEmail || "").trim().toLowerCase();
        const password = String(req.body?.password || "");

        if (!oldEmail || !newEmail || !password ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
            return res.status(400).json({
                success: false,
                message: "Enter the current email, a valid new email and your account password."
            });
        }

        await validateEmailDomain(newEmail);

        const customer = await Customer.findOne({ email: oldEmail }).select("+password");
        if (!customer || customer.emailVerified || customer.accountStatus !== "active") {
            return res.status(400).json({
                success: false,
                message: "This unverified account could not be updated. Check the current email and try again."
            });
        }

        const passwordMatches = await bcrypt.compare(password, customer.password);
        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: "The account password is incorrect."
            });
        }

        if (newEmail === oldEmail) {
            return res.status(400).json({
                success: false,
                message: "Enter a different email address."
            });
        }

        const existing = await Customer.findOne({ email: newEmail }).select("_id");
        if (existing) {
            return res.status(409).json({
                success: false,
                message: "That email address is already associated with an account."
            });
        }

        customer.email = newEmail;
        customer.emailVerificationTokenHash = undefined;
        customer.emailVerificationExpiresAt = undefined;
        customer.emailDeliveryStatus = "not_sent";
        customer.emailDeliveryMessageId = undefined;
        customer.emailDeliveryAcceptedAt = undefined;
        customer.emailDeliveryError = undefined;
        await customer.save();

        try {
            await issueVerificationEmail(customer);
        } catch (mailError) {
            return res.status(503).json({
                success: false,
                accountUpdated: true,
                code: mailError.code || "EMAIL_SEND_FAILED",
                message: "Your account email was updated, but Gmail did not accept the verification email. Check the new address and try again."
            });
        }

        return res.status(200).json({
            success: true,
            verificationRequired: true,
            message: "Gmail accepted the verification email for sending. Delivery to the recipient's inbox is not yet confirmed."
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "That email address is already associated with an account."
            });
        }

        return res.status(400).json({
            success: false,
            code: error.code || "EMAIL_UPDATE_FAILED",
            message: error.message || "Unable to update the email address."
        });
    }
};

/* -------------------- RESEND VERIFICATION EMAIL -------------------- */

export const resendCustomerVerification = async (req, res) => {
    try {
        const email = String(req.body?.email || "").trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        const customer = await Customer.findOne({ email })
            .select("+emailVerificationTokenHash +emailVerificationExpiresAt +emailVerificationLastSentAt");

        // Keep the response identical to avoid revealing registered addresses.
        if (!customer || customer.emailVerified || customer.accountStatus !== "active") {
            return res.status(200).json({
                success: true,
                message: "If an unverified account exists for that email, a new verification link will be sent."
            });
        }

        if (
            customer.emailVerificationLastSentAt &&
            Date.now() - customer.emailVerificationLastSentAt.getTime() < 60 * 1000
        ) {
            return res.status(200).json({
                success: true,
                message: "If an unverified account exists for that email, a new verification link will be sent."
            });
        }

        await issueVerificationEmail(customer);

        return res.status(200).json({
            success: true,
            message: "If an unverified account exists for that email, a new verification link will be sent."
        });
    } catch (error) {
        console.error("Resend verification email error:", error.message);
        return res.status(503).json({
            success: false,
            message: "Unable to send the verification email right now. Please try again later."
        });
    }
};


/* -------------------- CUSTOMER PASSWORD RECOVERY -------------------- */

export const requestCustomerPasswordReset = async (req, res) => {
    const response = {
        success: true,
        message: "If an active account exists for that email, a password reset link will be sent."
    };

    try {
        const email = typeof req.body?.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(200).json(response);
        }

        const customer = await Customer.findOne({
            email,
            accountStatus: "active",
            emailVerified: true
        }).select("+passwordResetTokenHash +passwordResetExpiresAt +passwordResetLastSentAt");

        if (!customer) return res.status(200).json(response);

        if (
            customer.passwordResetLastSentAt &&
            Date.now() - customer.passwordResetLastSentAt.getTime() < 60 * 1000
        ) {
            return res.status(200).json(response);
        }

        const rawToken = createVerificationToken();
        customer.passwordResetTokenHash = hashVerificationToken(rawToken);
        customer.passwordResetExpiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
        customer.passwordResetLastSentAt = new Date();
        await customer.save();

        try {
            await sendPasswordResetEmail({
                to: customer.email,
                name: customer.name,
                resetUrl: getPasswordResetUrl(rawToken)
            });
        } catch (mailError) {
            customer.passwordResetTokenHash = undefined;
            customer.passwordResetExpiresAt = undefined;
            await customer.save();
            console.error("Customer password reset email failed:", mailError.message);
        }

        return res.status(200).json(response);
    } catch (error) {
        console.error("Customer password reset request error:", error.message);
        return res.status(200).json(response);
    }
};

export const resetCustomerPassword = async (req, res) => {
    try {
        const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
        const password = typeof req.body?.password === "string" ? req.body.password : "";

        if (!/^[a-f0-9]{64}$/i.test(token)) {
            return res.status(400).json({
                success: false,
                message: "This password reset link is invalid or has expired. Request a new one."
            });
        }

        if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
            return res.status(400).json({
                success: false,
                message: "Your password must be at least 8 characters and no more than 72 UTF-8 bytes."
            });
        }

        const updatedCustomer = await Customer.findOneAndUpdate(
            {
                passwordResetTokenHash: hashVerificationToken(token),
                passwordResetExpiresAt: { $gt: new Date() },
                emailVerified: true,
                accountStatus: "active"
            },
            {
                $set: {
                    password: await bcrypt.hash(password, 12)
                },
                $unset: {
                    passwordResetTokenHash: "",
                    passwordResetExpiresAt: ""
                },
                $inc: { authVersion: 1 }
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!updatedCustomer) {
            return res.status(400).json({
                success: false,
                message: "This password reset link is invalid or has expired. Request a new one."
            });
        }

        clearCustomerAuthCookie(res);

        return res.status(200).json({
            success: true,
            message: "Your password has been changed. Please sign in with your new password."
        });
    } catch (error) {
        console.error("Customer password reset error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to reset your password right now."
        });
    }
};


/* -------------------- CUSTOMER LOGIN -------------------- */

export const loginCustomer = async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid email and password."
            });
        }

        const cleanEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid email and password."
            });
        }

        const customer = await Customer.findOne({
            email: cleanEmail
        }).select("+password +authVersion");

        if (!customer) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const isPasswordValid = await bcrypt.compare(
            String(password),
            customer.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        if (customer.accountStatus !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your account is currently unavailable."
            });
        }

        if (!customer.emailVerified) {
            return res.status(403).json({
                success: false,
                code: "EMAIL_NOT_VERIFIED",
                message: "Please verify your email address before signing in."
            });
        }

        setCustomerCookie(res, customer);

        return res.status(200).json({
            success: true,
            message: "Login successful.",
            customer: {
                id: customer._id,
                name: customer.name,
                email: customer.email,
                phone: customer.phone,
                addresses: customer.addresses
            }
        });

    } catch (error) {
        console.error("Customer login error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to log in."
        });
    }
};


/* -------------------- GET LOGGED-IN CUSTOMER -------------------- */

export const getMyCustomerProfile = async (req, res) => {
    try {
        const customer = await Customer.findById(req.customer._id);

        if (!customer || customer.accountStatus !== "active") {
            return res.status(404).json({
                success: false,
                message: "Customer account not found."
            });
        }

        return res.status(200).json({
            success: true,
            customer: {
                id: customer._id,
                name: customer.name,
                email: customer.email,
                phone: customer.phone,
                addresses: customer.addresses,
                createdAt: customer.createdAt
            }
        });

    } catch (error) {
        console.error("Customer profile error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve customer profile."
        });
    }
};


/* -------------------- UPDATE CUSTOMER PROFILE -------------------- */

export const updateMyCustomerProfile = async (req, res) => {
    try {
        const { name, phone } = req.body;

        const updates = {};

        if (name !== undefined) {
            const cleanName = String(name).trim();

            if (cleanName.length < 2 || cleanName.length > 100) {
                return res.status(400).json({
                    success: false,
                    message: "Name must contain between 2 and 100 characters."
                });
            }

            updates.name = cleanName;
        }

        if (phone !== undefined) {
            const cleanPhone = String(phone).trim();

            if (!/^\+?[0-9\s()-]{10,20}$/.test(cleanPhone)) {
                return res.status(400).json({
                    success: false,
                    message: "Please enter a valid mobile number."
                });
            }

            updates.phone = cleanPhone;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid profile information was provided."
            });
        }

        const customer = await Customer.findOneAndUpdate(
            {
                _id: req.customer._id,
                accountStatus: "active"
            },
            { $set: updates },
            {
                new: true,
                runValidators: true
            }
        );

        if (!customer) {
            return res.status(404).json({
                success: false,
                message: "Customer account not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully.",
            customer: {
                id: customer._id,
                name: customer.name,
                email: customer.email,
                phone: customer.phone,
                addresses: customer.addresses
            }
        });

    } catch (error) {
        console.error("Customer profile update error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to update customer profile."
        });
    }
};


/* -------------------- CHANGE CUSTOMER PASSWORD -------------------- */

export const changeCustomerPassword = async (req, res) => {
    try {
        const currentPassword = typeof req.body?.currentPassword === "string"
            ? req.body.currentPassword
            : "";
        const newPassword = typeof req.body?.newPassword === "string"
            ? req.body.newPassword
            : "";

        if (
            !currentPassword ||
            newPassword.length < 8 ||
            Buffer.byteLength(newPassword, "utf8") > 72
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter your current password and a new password of at least 8 characters."
            });
        }

        const customer = await Customer.findById(req.customer._id)
            .select("+password +authVersion");

        if (!customer || customer.accountStatus !== "active" || !customer.emailVerified) {
            return res.status(404).json({
                success: false,
                message: "Customer account not found."
            });
        }

        const currentPasswordMatches = await bcrypt.compare(
            currentPassword,
            customer.password
        );

        if (!currentPasswordMatches) {
            return res.status(401).json({
                success: false,
                message: "Your current password is incorrect."
            });
        }

        if (await bcrypt.compare(newPassword, customer.password)) {
            return res.status(400).json({
                success: false,
                message: "Choose a password you have not used for this account."
            });
        }

        customer.password = await bcrypt.hash(newPassword, 12);
        customer.authVersion = Number(customer.authVersion || 0) + 1;
        await customer.save();

        clearCustomerAuthCookie(res);

        return res.status(200).json({
            success: true,
            message: "Your password has been changed. Please sign in again."
        });
    } catch (error) {
        console.error("Customer password change error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to change your password right now."
        });
    }
};


/* -------------------- CUSTOMER LOGOUT -------------------- */

export const logoutCustomer = async (req, res) => {
    const token = req.cookies?.mizumi_customer_token;

    if (token) {
        if (!process.env.CUSTOMER_JWT_SECRET) {
            clearCustomerAuthCookie(res);
            return res.status(503).json({
                success: false,
                message: "Unable to securely end this session right now. Please try again."
            });
        }

        try {
            const decoded = jwt.verify(token, getCustomerSecret());

            if (decoded.role === "customer" && decoded.customerId) {
                await Customer.updateOne(
                    { _id: decoded.customerId },
                    { $inc: { authVersion: 1 } }
                );
            }
        } catch (error) {
            // An invalid or expired token is already unusable; other errors mean revocation failed.
            if (!["JsonWebTokenError", "TokenExpiredError"].includes(error.name)) {
                console.error("Customer logout session invalidation error:", error.message);
                clearCustomerAuthCookie(res);
                return res.status(503).json({
                    success: false,
                    message: "We couldn't securely end your session. Please try again."
                });
            }
        }
    }

    clearCustomerAuthCookie(res);

    return res.status(200).json({
        success: true,
        message: "Logged out successfully."
    });
};
