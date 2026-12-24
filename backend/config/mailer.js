import nodemailer from "nodemailer";
import { resolveMx, resolve4, resolve6 } from "node:dns/promises";

let transporter;

const getTransporter = () => {
    if (transporter) return transporter;

    const { SMTP_USER, SMTP_PASS } = process.env;

    if (!SMTP_USER || !SMTP_PASS) {
        throw new Error("SMTP_USER and SMTP_PASS must be configured.");
    }

    transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: SMTP_USER,
            pass: SMTP_PASS
        }
    });

    return transporter;
};


export const validateEmailDomain = async email => {
    const domain = String(email || "").trim().toLowerCase().split("@").pop();
    if (!domain || !domain.includes(".")) {
        const error = new Error("Please enter a valid email address.");
        error.code = "EMAIL_DOMAIN_INVALID";
        throw error;
    }

    try {
        const mx = await resolveMx(domain);
        if (mx.length > 0) return { valid: true, checked: true };
    } catch (error) {
        if (error.code === "ENOTFOUND") {
            const invalid = new Error("This email domain does not appear to exist. Check the address and try again.");
            invalid.code = "EMAIL_DOMAIN_NOT_FOUND";
            throw invalid;
        }
        if (["ESERVFAIL", "EAI_AGAIN", "ETIMEOUT"].includes(error.code)) {
            // Temporary DNS failure must not be treated as proof of a bad address.
            return { valid: true, checked: false };
        }
        if (error.code !== "ENODATA") throw error;
    }

    const [ipv4, ipv6] = await Promise.allSettled([resolve4(domain), resolve6(domain)]);
    if (ipv4.status === "fulfilled" || ipv6.status === "fulfilled") {
        return { valid: true, checked: true };
    }

    const invalid = new Error("This email domain cannot receive email. Check the address and try again.");
    invalid.code = "EMAIL_DOMAIN_NOT_FOUND";
    throw invalid;
};

export const wasRecipientAccepted = (info, recipient) => {
    const target = String(recipient || "").trim().toLowerCase();
    const accepted = (info?.accepted || []).some(value =>
        String(typeof value === "string" ? value : value.address).toLowerCase() === target
    );
    const rejected = (info?.rejected || []).some(value =>
        String(typeof value === "string" ? value : value.address).toLowerCase() === target
    );
    return accepted && !rejected;
};

const escapeEmailHtml = value => String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
})[character]);

export const sendOrderCancellationEmail = async ({ to, name, orderNumber, refundStatus, refundAmount }) => {
    const mailer = getTransporter();
    const refundMessage = refundStatus === "queued"
        ? `A refund of ₹${Number(refundAmount || 0).toFixed(2)} has been queued. It will be processed through the original payment method once payment-gateway refund processing is enabled.`
        : refundStatus === "requires_review"
            ? "Your payment requires a manual refund review. Our team will follow up with you."
            : "No refund is due for this order.";
    const safeName = escapeEmailHtml(name || "Customer");
    const safeOrderNumber = escapeEmailHtml(orderNumber || "your order");
    const safeRefundMessage = escapeEmailHtml(refundMessage);

    return mailer.sendMail({
        from: {
            name: "MIZUMI Aquatics",
            address: process.env.SMTP_USER
        },
        to,
        subject: `Order ${orderNumber || ""} cancelled — MIZUMI Aquatics`,
        text: `Hello ${name || "Customer"},\n\nYour order ${orderNumber || ""} was automatically cancelled because it was not accepted within 3 days of being placed.\n\n${refundMessage}\n\nIf you have questions, please contact MIZUMI Aquatics.\n\nMIZUMI Aquatics`,
        html: `
            <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;color:#25352f">
                <h2 style="color:#173d35">Your order was cancelled</h2>
                <p>Hello ${safeName},</p>
                <p>Order <strong>${safeOrderNumber}</strong> was automatically cancelled because it was not accepted within 3 days of being placed.</p>
                <p>${safeRefundMessage}</p>
                <p>If you have questions, please contact MIZUMI Aquatics.</p>
                <p style="margin-top:30px">MIZUMI Aquatics</p>
            </div>
        `
    });
};

export const sendVerificationEmail = async ({ to, name, verificationUrl }) => {
    const mailer = getTransporter();

    const info = await mailer.sendMail({
        from: {
            name: "MIZUMI Aquatics",
            address: process.env.SMTP_USER
        },
        to,
        subject: "Verify your MIZUMI Aquatics email",
        // Ask the SMTP server for a permanent-failure DSN when supported.
        // Gmail may not provide this extension; acceptance is not inbox delivery.
        dsn: {
            id: `mizumi-verification-${Date.now()}`,
            return: "headers",
            notify: ["failure"],
            recipient: to
        },
        text: `Hello ${name},\n\nPlease verify your email address by opening this link:\n${verificationUrl}\n\nThis link expires in 30 minutes. If you did not create this account, you can ignore this email.\n\nMIZUMI Aquatics`,
        html: `
            <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;color:#17211d">
                <h2 style="margin-bottom:8px">Welcome to MIZUMI Aquatics</h2>
                <p>Hello ${String(name).replace(/[&<>"']/g, character => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[character]))},</p>
                <p>Please verify your email address to activate your customer account.</p>
                <p style="margin:28px 0">
                    <a href="${verificationUrl}" style="background:#123f35;color:#fff;padding:13px 22px;text-decoration:none;border-radius:6px;display:inline-block">Verify Email Address</a>
                </p>
                <p>This link expires in 30 minutes. If you did not create this account, you can ignore this email.</p>
                <p style="margin-top:30px">MIZUMI Aquatics</p>
            </div>
        `
    });

    if (!wasRecipientAccepted(info, to)) {
        const error = new Error("Gmail did not accept the verification recipient.");
        error.code = "EMAIL_RECIPIENT_REJECTED";
        throw error;
    }

    return { messageId: info.messageId, accepted: true, response: info.response || null };
};

export const sendPasswordResetEmail = async ({ to, name, resetUrl }) => {
    const mailer = getTransporter();
    const safeName = escapeEmailHtml(name || "Customer");

    const info = await mailer.sendMail({
        from: {
            name: "MIZUMI Aquatics",
            address: process.env.SMTP_USER
        },
        to,
        subject: "Reset your MIZUMI Aquatics password",
        text: ["Hello " + (name || "Customer") + ",", "", "We received a request to reset your MIZUMI Aquatics password. Open this link to choose a new password:", resetUrl, "", "This link expires in 30 minutes. If you did not request this, you can ignore this email.", "", "MIZUMI Aquatics"].join("\n"),
        html: `
            <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;color:#17211d">
                <h2 style="margin-bottom:8px">Reset your password</h2>
                <p>Hello ${safeName},</p>
                <p>We received a request to reset your MIZUMI Aquatics password.</p>
                <p style="margin:28px 0">
                    <a href="${resetUrl}" style="background:#123f35;color:#fff;padding:13px 22px;text-decoration:none;border-radius:6px;display:inline-block">Reset Password</a>
                </p>
                <p>This link expires in 30 minutes. If you did not request this, you can ignore this email.</p>
                <p style="margin-top:30px">MIZUMI Aquatics</p>
            </div>
        `
    });

    if (!wasRecipientAccepted(info, to)) {
        const error = new Error("Gmail did not accept the password reset recipient.");
        error.code = "EMAIL_RECIPIENT_REJECTED";
        throw error;
    }

    return { messageId: info.messageId, accepted: true, response: info.response || null };
};
