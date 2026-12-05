import test from "node:test";
import assert from "node:assert/strict";
import {addDays,validDateKey,resolveRange} from "../services/analytics/dateRangeService.js";
const now=new Date("2026-12-05T18:00:00.000Z");
test("validates calendar dates",()=>{assert.equal(validDateKey("2024-02-29"),true);assert.equal(validDateKey("2026-02-29"),false);assert.equal(validDateKey("2026-13-01"),false);});
test("adds calendar days across boundaries",()=>{assert.equal(addDays("2026-12-01",-1),"2026-11-30");assert.equal(addDays("2026-12-31",1),"2027-01-01");});
test("uses Kolkata calendar days and previous equivalent range",()=>{const r=resolveRange({period:"7d"},now);assert.equal(r.from,"2026-11-29");assert.equal(r.to,"2026-12-05");assert.equal(r.start.toISOString(),"2026-11-28T18:30:00.000Z");assert.equal(r.end.toISOString(),"2026-12-05T18:30:00.000Z");assert.equal(r.prevFrom,"2026-11-22");assert.equal(r.prevTo,"2026-11-28");});
test("resolves this and last month",()=>{assert.equal(resolveRange({period:"thisMonth"},now).from,"2026-12-01");const r=resolveRange({period:"lastMonth"},now);assert.equal(r.from,"2026-11-01");assert.equal(r.to,"2026-11-30");});
test("rejects invalid, reversed, long and unsupported ranges",()=>{assert.throws(()=>resolveRange({from:"2026-02-30",to:"2026-03-01"},now),/valid from and to/);assert.throws(()=>resolveRange({from:"2026-03-02",to:"2026-03-01"},now),/must not be after/);assert.throws(()=>resolveRange({from:"2025-01-01",to:"2026-12-05"},now),/cannot exceed/);assert.throws(()=>resolveRange({period:"90d"},now),/Unsupported/);});
