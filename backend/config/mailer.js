import nodemailer from "nodemailer";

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

    return mailer.sendMail({
        from: {
            name: "MIZUMI Aquatics",
            address: process.env.SMTP_USER
        },
        to,
        subject: "Verify your MIZUMI Aquatics email",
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
};
