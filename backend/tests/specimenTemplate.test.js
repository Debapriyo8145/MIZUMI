import test from "node:test";
import assert from "node:assert/strict";
import FishSpecimen from "../models/FishSpecimen.js";
import { createSpecimen, getPublicSpecimenById } from "../controllers/fishSpecimenController.js";

function response() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

function createPayload(extra = {}) {
    return {
        specimenId: "MZ-TEMPLATE-01",
        species: "Goldfish",
        title: "Signature specimen",
        price: 4500,
        ...extra
    };
}

test("new and legacy specimen records resolve to Template 01 by default", () => {
    const specimen = new FishSpecimen(createPayload());
    assert.equal(specimen.presentationTemplate, "template-01");
    assert.deepEqual(FishSpecimen.schema.path("presentationTemplate").enumValues, [
        "template-01", "template-02", "template-03", "template-04", "template-05"
    ]);
});

test("admin specimen creation persists the selected available presentation template", async t => {
    let savedPayload;
    const id = "64b000000000000000000001";
    t.mock.method(FishSpecimen, "create", async payload => {
        savedPayload = payload;
        return { _id: id };
    });
    t.mock.method(FishSpecimen, "findById", () => ({
        select() { return this; },
        lean: async () => ({ ...savedPayload, _id: id })
    }));

    const res = response();
    await createSpecimen({ body: createPayload({ presentationTemplate: "template-01" }) }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(savedPayload.presentationTemplate, "template-01");
    assert.equal(res.body.specimen.presentationTemplate, "template-01");
});

test("unfinished templates cannot be assigned through the specimen API", async t => {
    const create = t.mock.method(FishSpecimen, "create", async () => assert.fail("invalid template must be rejected before database write"));
    for (const id of ["template-02", "template-03", "template-04", "template-05", "invalid"]) {
        const res = response();
        await createSpecimen({ body: createPayload({ presentationTemplate: id }) }, res);
        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /not available yet/i);
    }
    assert.equal(create.mock.callCount(), 0);
});

test("public specimen detail includes the saved presentation template", async t => {
    let projection = "";
    let filter;
    const specimen = {
        specimenId: "MZ-TEMPLATE-01",
        title: "Signature specimen",
        presentationTemplate: "template-01"
    };
    t.mock.method(FishSpecimen, "findOne", value => {
        filter = value;
        return ({
        select(value) { projection = value; return this; },
        lean: async () => specimen
        });
    });
    const res = response();
    await getPublicSpecimenById({ params: { specimenId: "mz-template-01" } }, res);
    assert.equal(res.statusCode, 200);
    assert.match(projection, /presentationTemplate/);
    assert.deepEqual(filter.status, { $in: ["available", "reserved", "sold"] });
    assert.equal(res.body.specimen.presentationTemplate, "template-01");
});
