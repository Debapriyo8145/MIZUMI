import test from "node:test";
import assert from "node:assert/strict";
import { wasRecipientAccepted } from "../config/mailer.js";

test("Gmail recipient is accepted when Nodemailer lists the exact recipient", () => {
    assert.equal(wasRecipientAccepted({
        accepted: ["person@example.com"],
        rejected: []
    }, "person@example.com"), true);
});

test("Gmail recipient is not accepted when Nodemailer rejects the recipient", () => {
    assert.equal(wasRecipientAccepted({
        accepted: [],
        rejected: ["person@example.com"]
    }, "person@example.com"), false);
});

test("Gmail recipient is not accepted when another recipient was accepted", () => {
    assert.equal(wasRecipientAccepted({
        accepted: ["other@example.com"],
        rejected: []
    }, "person@example.com"), false);
});

test("Gmail recipient acceptance comparison is case-insensitive", () => {
    assert.equal(wasRecipientAccepted({
        accepted: ["Person@Example.com"],
        rejected: []
    }, "person@example.com"), true);
});

test("Gmail recipient acceptance is false for missing SMTP response fields", () => {
    assert.equal(wasRecipientAccepted({}, "person@example.com"), false);
});
