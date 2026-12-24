
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import Admin from "../models/Admin.js";

export const adminLogin = async (req, res) => {
    try {
        const { email, password } = req.body || {};

        // Validate input types and bounds before calling string or bcrypt methods.
        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid email and password are required."
            });
        }

        const cleanEmail = email.trim().toLowerCase();
        if (
            cleanEmail.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid email and password."
            });
        }

        // Find admin and explicitly include the hidden password field.
        const admin = await Admin.findOne({
            email: cleanEmail
        }).select("+password +authVersion");

        // Use the same response for unknown email and wrong password
        if (!admin) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const isPasswordValid = await bcrypt.compare(
            password,
            admin.password
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        if (!process.env.JWT_SECRET) {
            throw new Error("JWT_SECRET is not configured.");
        }

        // Generate authentication token
        const token = jwt.sign(
            {
                adminId: admin._id.toString(),
                role: admin.role,
                authVersion: Number(admin.authVersion || 0)
            },
            process.env.JWT_SECRET,
            { expiresIn: "8h" }
        );

        return res.status(200).json({
            success: true,
            message: "Admin login successful.",
            token,
            admin: {
                id: admin._id,
                email: admin.email,
                role: admin.role
            }
        });

    } catch (error) {
        console.error("Admin login error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Something went wrong during login."
        });
    }
};

export const adminLogout = async (req, res) => {
    try {
        await Admin.updateOne(
            { _id: req.admin._id },
            { $inc: { authVersion: 1 } }
        );

        return res.status(200).json({
            success: true,
            message: "Admin session revoked."
        });
    } catch (error) {
        console.error("Admin logout error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to end the admin session."
        });
    }
};
