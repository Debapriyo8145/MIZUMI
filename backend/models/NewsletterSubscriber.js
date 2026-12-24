import mongoose from "mongoose";

const newsletterSubscriberSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            maxlength: 254,
            match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        },
        source: {
            type: String,
            trim: true,
            maxlength: 120,
            default: "website"
        },
        status: {
            type: String,
            enum: ["active", "unsubscribed"],
            default: "active",
            index: true
        },
        subscribedAt: {
            type: Date,
            default: Date.now
        }
    },
    { timestamps: true }
);

newsletterSubscriberSchema.index({ email: 1 }, { unique: true });

const NewsletterSubscriber =
    mongoose.models.NewsletterSubscriber ||
    mongoose.model("NewsletterSubscriber", newsletterSubscriberSchema);

export default NewsletterSubscriber;
