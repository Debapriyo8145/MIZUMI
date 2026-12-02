import crypto from "crypto";
import mongoose from "mongoose";
import Expense from "../models/Expense.js";

const MAX_IMPORT_ROWS = 1000;
const MAX_CSV_BYTES = 2 * 1024 * 1024;

function sendError(res, status, message) {
    return res.status(status).json({ success: false, message });
}

function roundMoney(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseDate(value, fieldName, required = false) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate(), 12));
    }
    const raw = String(value || "").trim();
    if (!raw) {
        if (required) throw new Error(`${fieldName} is required.`);
        return null;
    }

    let match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    let year, month, day;
    if (match) {
        [, year, month, day] = match;
    } else {
        match = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        if (!match) throw new Error(`${fieldName} must use YYYY-MM-DD or DD/MM/YYYY.`);
        [, day, month, year] = match;
    }

    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), 12));
    if (
        date.getUTCFullYear() !== Number(year) ||
        date.getUTCMonth() !== Number(month) - 1 ||
        date.getUTCDate() !== Number(day)
    ) {
        throw new Error(`${fieldName} is not a valid calendar date.`);
    }
    return date;
}

function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;

    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (quoted) {
            if (char === '"' && text[i + 1] === '"') {
                field += '"';
                i++;
            } else if (char === '"') {
                quoted = false;
            } else {
                field += char;
            }
        } else if (char === '"' && field.length === 0) {
            quoted = true;
        } else if (char === ",") {
            row.push(field);
            field = "";
        } else if (char === "\n") {
            row.push(field.replace(/\r$/, ""));
            if (row.some(value => value.trim() !== "")) rows.push(row);
            row = [];
            field = "";
        } else {
            field += char;
        }
    }

    if (quoted) throw new Error("CSV contains an unclosed quoted field.");
    row.push(field.replace(/\r$/, ""));
    if (row.some(value => value.trim() !== "")) rows.push(row);
    return rows;
}

function normalizeHeader(value) {
    return String(value || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function makeDedupeKey(expense) {
    const source = [
        expense.category,
        expense.description.toLowerCase(),
        expense.amount.toFixed(2),
        expense.incurredDate.toISOString().slice(0, 10),
        expense.vendor.toLowerCase(),
        expense.reference.toLowerCase()
    ].join("|");
    return crypto.createHash("sha256").update(source).digest("hex");
}

function validateExpenseInput(body, allowDefaults = false) {
    const category = String(body.category || "").trim().toLowerCase();
    const description = String(body.description || "").trim();
    const amount = Number(body.amount);

    if (!category || category.length > 60) throw new Error("Enter a category (maximum 60 characters).");
    if (!description || description.length > 300) throw new Error("Enter a description (maximum 300 characters).");
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) throw new Error("Enter a valid expense amount greater than zero.");

    const incurredDate = parseDate(body.incurredDate, "Incurred date", true);
    const paidDate = parseDate(body.paidDate, "Paid date", false);
    const paymentStatus = String(body.paymentStatus || (allowDefaults ? (paidDate ? "paid" : "unpaid") : "paid")).toLowerCase();
    const permittedStatuses = ["paid", "unpaid", "partially_paid"];
    if (!permittedStatuses.includes(paymentStatus)) throw new Error("Payment status must be paid, unpaid or partially_paid.");
    const paidAmount = body.paidAmount === undefined || body.paidAmount === "" 
        ? (paymentStatus === "paid" ? roundMoney(amount) : 0)
        : roundMoney(Number(body.paidAmount));
    if (!Number.isFinite(paidAmount) || paidAmount < 0 || paidAmount > roundMoney(amount)) {
        throw new Error("Paid amount must be between zero and the total expense amount.");
    }
    if (paymentStatus === "paid" && paidAmount !== roundMoney(amount)) throw new Error("Paid amount must equal the full expense amount when status is paid.");
    if (paymentStatus === "unpaid" && paidAmount !== 0) throw new Error("Paid amount must be zero when status is unpaid.");
    if (paymentStatus === "partially_paid" && (paidAmount <= 0 || paidAmount >= roundMoney(amount))) throw new Error("Enter a paid amount lower than the full expense amount for a partial payment.");
    if (paymentStatus !== "unpaid" && !paidDate) throw new Error("Paid date is required when some payment has been made.");
    if (paidDate && paidDate < incurredDate) throw new Error("Paid date cannot be earlier than incurred date.");

    const paymentMethod = String(body.paymentMethod || "").trim().toLowerCase();
    if (paymentMethod && !["cash", "upi", "bank_transfer", "card", "other"].includes(paymentMethod)) {
        throw new Error("Choose a valid payment method.");
    }

    return {
        category,
        description,
        amount: roundMoney(amount),
        paidAmount,
        incurredDate,
        paidDate,
        paymentStatus,
        paymentMethod,
        vendor: String(body.vendor || "").trim().slice(0, 120),
        reference: String(body.reference || "").trim().slice(0, 120),
        notes: String(body.notes || "").trim().slice(0, 1000)
    };
}

export const getExpenses = async (req, res) => {
    try {
        const page = Math.max(1, Math.min(100000, Number.parseInt(req.query.page, 10) || 1));
        const limit = Math.max(1, Math.min(100, Number.parseInt(req.query.limit, 10) || 20));
        const filter = {};
        if (req.query.category) filter.category = String(req.query.category).trim().toLowerCase();
        if (req.query.paymentStatus) filter.paymentStatus = String(req.query.paymentStatus);
        if (req.query.from || req.query.to) {
            filter.incurredDate = {};
            if (req.query.from) filter.incurredDate.$gte = parseDate(req.query.from, "From date", true);
            if (req.query.to) filter.incurredDate.$lte = parseDate(req.query.to, "To date", true);
        }

        const [expenses, total, totals] = await Promise.all([
            Expense.find(filter).sort({ incurredDate: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            Expense.countDocuments(filter),
            Expense.aggregate([
                { $match: filter },
                { $group: {
                    _id: null,
                    totalExpense: { $sum: "$amount" },
                    paidExpense: { $sum: "$paidAmount" },
                    unpaidExpense: { $sum: { $subtract: ["$amount", "$paidAmount"] } }
                } }
            ])
        ]);

        return res.json({
            success: true,
            expenses,
            pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
            summary: {
                totalExpense: roundMoney(totals[0]?.totalExpense || 0),
                paidExpense: roundMoney(totals[0]?.paidExpense || 0),
                unpaidExpense: roundMoney(totals[0]?.unpaidExpense || 0)
            }
        });
    } catch (error) {
        return sendError(res, 400, error.message || "Unable to retrieve expenses.");
    }
};

export const createExpense = async (req, res) => {
    try {
        const values = validateExpenseInput(req.body || {});
        const expense = await Expense.create({
            ...values,
            source: "manual",
            createdBy: req.admin?._id || null
        });
        return res.status(201).json({ success: true, message: "Expense recorded.", expense });
    } catch (error) {
        if (error.name === "ValidationError") return sendError(res, 400, error.message);
        return sendError(res, 400, error.message || "Unable to record expense.");
    }
};

export const importExpensesCsv = async (req, res) => {
    try {
        if (!req.file?.buffer?.length) return sendError(res, 400, "Choose a CSV file to import.");
        if (req.file.size > MAX_CSV_BYTES) return sendError(res, 413, "CSV file must be 2 MB or smaller.");

        const csvText = req.file.buffer.toString("utf8").replace(/^\uFEFF/, "");
        const rows = parseCsv(csvText);
        if (rows.length < 2) return sendError(res, 400, "CSV must contain a header row and at least one expense row.");
        if (rows.length - 1 > MAX_IMPORT_ROWS) return sendError(res, 400, `Import is limited to ${MAX_IMPORT_ROWS} rows per file.`);

        const headers = rows[0].map(normalizeHeader);
        const required = ["category", "description", "amount", "incurred_date"];
        const missing = required.filter(name => !headers.includes(name));
        if (missing.length) return sendError(res, 400, `Missing required CSV columns: ${missing.join(", ")}.`);

        const batchId = `CSV-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
        const valid = [];
        const errors = [];
        const seen = new Set();

        for (let index = 1; index < rows.length; index++) {
            const cells = rows[index];
            const raw = Object.fromEntries(headers.map((header, column) => [header, cells[column] ?? ""]));
            try {
                const values = validateExpenseInput({
                    ...raw,
                    incurredDate: raw.incurred_date,
                    paidDate: raw.paid_date,
                    paymentStatus: raw.payment_status,
                    paymentMethod: raw.payment_method,
                    paidAmount: raw.paid_amount
                }, true);
                const dedupeKey = makeDedupeKey(values);
                if (seen.has(dedupeKey)) {
                    errors.push({ row: index + 1, message: "Duplicate row in this CSV; skipped.", type: "duplicate" });
                    continue;
                }
                seen.add(dedupeKey);
                valid.push({ ...values, dedupeKey, source: "csv_import", importBatchId: batchId, createdBy: req.admin?._id || null });
            } catch (error) {
                errors.push({ row: index + 1, message: error.message, type: "invalid" });
            }
        }

        const keys = valid.map(item => item.dedupeKey);
        const existing = keys.length
            ? new Set((await Expense.find({ dedupeKey: { $in: keys } }).select("dedupeKey").lean()).map(item => item.dedupeKey))
            : new Set();
        const toInsert = valid.filter(item => !existing.has(item.dedupeKey));
        const alreadyImported = valid.length - toInsert.length;

        let inserted = 0;
        if (toInsert.length) {
            try {
                const result = await Expense.insertMany(toInsert, { ordered: false });
                inserted = result.length;
            } catch (error) {
                inserted = Number(error.insertedDocs?.length || 0);
            }
        }

        return res.status(200).json({
            success: true,
            message: "CSV import processed.",
            batchId,
            summary: {
                rowsRead: rows.length - 1,
                imported: inserted,
                duplicatesSkipped: alreadyImported + errors.filter(item => item.type === "duplicate").length,
                invalidRows: errors.filter(item => item.type === "invalid").length
            },
            errors: errors.slice(0, 100)
        });
    } catch (error) {
        return sendError(res, 400, error.message || "Unable to import CSV expenses.");
    }
};

export const updateExpense = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return sendError(res, 400, "Invalid expense ID.");
        const expense = await Expense.findById(req.params.id);
        if (!expense) return sendError(res, 404, "Expense not found.");

        const next = validateExpenseInput({ ...expense.toObject(), ...req.body });
        Object.assign(expense, next);
        await expense.save();
        return res.json({ success: true, message: "Expense updated.", expense });
    } catch (error) {
        return sendError(res, 400, error.message || "Unable to update expense.");
    }
};
