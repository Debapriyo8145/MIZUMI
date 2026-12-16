import test from "node:test";
import assert from "node:assert/strict";
import { validateContactSubmission } from "../utils/contactValidation.js";

const validPayload = {
    name: "Debu Pal",
    email: "DEBU@example.com",
    phone: "9876543210",
    topic: "Fish availability",
    message: "I would like to know which fish are currently available."
};

test("accepts valid contact details and normalizes values", () => {
    const result = validateContactSubmission(validPayload);
    assert.equal(result.valid, true);
    assert.equal(result.data.email, "debu@example.com");
    assert.equal(result.data.name, "Debu Pal");
});

test("allows an omitted optional phone number", () => {
    const { phone, ...payload } = validPayload;
    const result = validateContactSubmission(payload);
    assert.equal(result.valid, true);
    assert.equal(result.data.phone, "");
});

test("rejects non-object payloads", () => {
    for (const payload of [null, undefined, "hello", [], 42]) {
        assert.equal(validateContactSubmission(payload).valid, false);
    }
});

test("rejects non-string required fields without throwing", () => {
    for (const field of ["name", "email", "topic", "message"]) {
        const payload = { ...validPayload, [field]: { value: "bad" } };
        assert.equal(validateContactSubmission(payload).valid, false);
    }
});

test("rejects non-string optional phone values", () => {
    assert.equal(
        validateContactSubmission({ ...validPayload, phone: 123456 }).valid,
        false
    );
});

test("enforces the existing model length limits", () => {
    assert.equal(validateContactSubmission({ ...validPayload, name: "A" }).valid, false);
    assert.equal(validateContactSubmission({ ...validPayload, name: "N".repeat(101) }).valid, false);
    assert.equal(validateContactSubmission({ ...validPayload, phone: "1".repeat(21) }).valid, false);
    assert.equal(validateContactSubmission({ ...validPayload, topic: "T".repeat(101) }).valid, false);
    assert.equal(validateContactSubmission({ ...validPayload, message: "short" }).valid, false);
    assert.equal(validateContactSubmission({ ...validPayload, message: "M".repeat(2001) }).valid, false);
});

test("rejects invalid and overlong email addresses", () => {
    assert.equal(validateContactSubmission({ ...validPayload, email: "not-an-email" }).valid, false);
    assert.equal(validateContactSubmission({ ...validPayload, email: "a".repeat(249) + "@x.com" }).valid, false);
});
