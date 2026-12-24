import NewsletterSubscriber from "../models/NewsletterSubscriber.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const subscribeNewsletter = async (req, res) => {
    const email = typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";

    if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
        return res.status(400).json({
            success: false,
            message: "Please provide a valid email address."
        });
    }

    const source = typeof req.body?.source === "string"
        ? req.body.source.trim().slice(0, 120)
        : "website";

    try {
        const existing = await NewsletterSubscriber.findOne({ email });

        if (existing?.status === "active") {
            return res.status(200).json({
                success: true,
                alreadySubscribed: true,
                message: "This email address is already subscribed."
            });
        }

        if (existing) {
            existing.status = "active";
            existing.source = source || existing.source;
            existing.subscribedAt = new Date();
            await existing.save();
        } else {
            try {
                await NewsletterSubscriber.create({
                    email,
                    source: source || "website"
                });
            } catch (error) {
                // A parallel request may have created the same unique email.
                if (error?.code !== 11000) throw error;
            }
        }

        return res.status(201).json({
            success: true,
            message: "You're subscribed to MIZUMI updates."
        });
    } catch (error) {
        console.error("Newsletter subscription error:", error);
        return res.status(500).json({
            success: false,
            message: "We couldn't save your subscription. Please try again."
        });
    }
};
