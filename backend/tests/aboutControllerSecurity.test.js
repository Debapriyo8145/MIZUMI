import test from "node:test";
import assert from "node:assert/strict";
import AboutPage from "../models/AboutPage.js";
import { updateAboutPage, getAboutPage } from "../controllers/aboutController.js";

const keys = ["meet", "care", "support", "customers", "services", "visit"];
const validBody = () => ({
    sections: keys.map(key => ({
        key,
        eyebrow: "An eyebrow",
        heading: "A heading",
        description: "A description",
        imageUrl: "",
        images: [],
        imageAlt: "An image",
        caption: "A caption",
        buttonText: "Explore",
        buttonUrl: "shop.html",
        isActive: true
    }))
});
function response() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

test("About controller accepts a valid existing editor payload", async t => {
    const stub = t.mock.method(AboutPage, "findByIdAndUpdate", async (_id, update) => ({ sections: update.$set.sections }));
    const res = response();
    await updateAboutPage({ body: validBody() }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.sections.length, keys.length);
    assert.equal(stub.mock.callCount(), 1);
});

test("About controller returns HTTP 400 for malformed bodies and sections", async () => {
    const invalidBodies = [
        undefined,
        null,
        "not-an-object",
        [],
        {},
        { sections: {} },
        { sections: [] },
        { sections: [null, ...validBody().sections.slice(1)] },
        { sections: [17, ...validBody().sections.slice(1)] }
    ];
    for (const body of invalidBodies) {
        const res = response();
        await updateAboutPage({ body }, res);
        assert.equal(res.statusCode, 400, JSON.stringify(body));
    }
});

test("About controller rejects duplicate, missing and unknown section keys", async () => {
    const duplicate = validBody();
    duplicate.sections[5].key = "meet";
    const missing = validBody();
    missing.sections[5].key = "unknown";
    const unknown = validBody();
    unknown.sections[0].unknown = "unexpected";
    for (const body of [duplicate, missing, unknown]) {
        const res = response();
        await updateAboutPage({ body }, res);
        assert.equal(res.statusCode, 400);
    }
});

test("About controller rejects wrong types, unsafe URLs, malformed images and more than twelve images", async () => {
    const cases = [];
    let body = validBody(); body.sections[0].isActive = "false"; cases.push(body);
    body = validBody(); body.sections[0].heading = { value: "object" }; cases.push(body);
    body = validBody(); body.sections[0].buttonUrl = "javascript:alert(1)"; cases.push(body);
    body = validBody(); body.sections[0].imageUrl = "http://insecure.example/image.jpg"; cases.push(body);
    body = validBody(); body.sections[0].images = "not-an-array"; cases.push(body);
    body = validBody(); body.sections[0].images = Array.from({ length: 13 }, () => "/uploads/image.webp"); cases.push(body);
    body = validBody(); body.sections[0].images = [null]; cases.push(body);
    body = validBody(); body.sections[0].description = "x".repeat(1501); cases.push(body);
    for (const invalid of cases) {
        const res = response();
        await updateAboutPage({ body: invalid }, res);
        assert.equal(res.statusCode, 400);
    }
});

test("About public GET replaces unsafe legacy URLs and filters unsafe gallery entries", async t => {
    t.mock.method(AboutPage, "findById", async () => ({
        sections: [{
            toObject: () => ({
                key: "meet",
                buttonUrl: "javascript:alert(1)",
                imageUrl: "data:text/html,bad",
                images: ["javascript:alert(1)", "/uploads/safe.webp"]
            })
        }]
    }));
    const res = response();
    await getAboutPage({}, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.sections[0].buttonUrl, "#");
    assert.equal(res.body.sections[0].imageUrl, "");
    assert.deepEqual(res.body.sections[0].images, ["/uploads/safe.webp"]);
});
