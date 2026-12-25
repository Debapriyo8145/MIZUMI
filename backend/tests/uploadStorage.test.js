import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import express from "express";
import chokidar from "chokidar";

import {
    homepageMediaUploadDirectory,
    resolveHomepageMediaUploadDirectory,
    uploadDirectory
} from "../config/uploads.js";
import { mountProductImageStaticDirectories } from "../middleware/productImageStatic.js";

test("development homepage media storage is outside the frontend workspace", () => {
    const workspace = path.resolve("C:/workspace/MIZUMI");
    const temp = path.resolve("C:/Users/test/AppData/Local/Temp");
    const directory = resolveHomepageMediaUploadDirectory({
        configuredDirectory: "",
        nodeEnv: "development",
        productDirectory: path.join(workspace, "backend/uploads/products"),
        temporaryDirectory: temp,
        workingDirectory: workspace
    });

    assert.equal(directory, path.join(temp, "mizumi-aquatics", "homepage-media"));
    assert.equal(path.relative(workspace, directory).startsWith(".."), true);
});

test("production homepage media keeps using the existing product upload directory", () => {
    const productDirectory = path.join(os.tmpdir(), "mizumi-production-upload-test");
    assert.equal(resolveHomepageMediaUploadDirectory({
        configuredDirectory: "",
        nodeEnv: "production",
        productDirectory
    }), productDirectory);
});

test("configured homepage media directory supports absolute and working-directory-relative paths", () => {
    const workingDirectory = path.resolve("C:/workspace/MIZUMI/backend");
    assert.equal(resolveHomepageMediaUploadDirectory({
        configuredDirectory: "D:/mizumi-media",
        workingDirectory
    }), "D:/mizumi-media");
    assert.equal(resolveHomepageMediaUploadDirectory({
        configuredDirectory: "../media",
        workingDirectory
    }), path.resolve(workingDirectory, "../media"));
});

test("stable product image URLs serve new homepage media and existing product files", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mizumi-static-test-"));
    const homepageDirectory = path.join(root, "homepage-media");
    const productDirectory = path.join(root, "products");
    await fs.mkdir(homepageDirectory);
    await fs.mkdir(productDirectory);
    await fs.writeFile(path.join(homepageDirectory, "homepage-social-test.webp"), "homepage-media");
    await fs.writeFile(path.join(productDirectory, "product-test.webp"), "product-media");

    const app = express();
    mountProductImageStaticDirectories(app, [homepageDirectory, productDirectory]);
    const server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));

    try {
        const base = `http://127.0.0.1:${server.address().port}/uploads/products`;
        const homepageResponse = await fetch(`${base}/homepage-social-test.webp`);
        const productResponse = await fetch(`${base}/product-test.webp`);
        assert.equal(await homepageResponse.text(), "homepage-media");
        assert.equal(await productResponse.text(), "product-media");
    } finally {
        server.closeAllConnections?.();
        await new Promise(resolve => server.close(resolve));
        await fs.rm(root, { recursive: true, force: true });
    }
});

test("workspace watcher sees an in-workspace upload but not the separated homepage media directory", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "mizumi-watcher-test-"));
    const workspaceUploads = path.join(root, "backend", "uploads", "products");
    const externalUploads = path.join(path.dirname(root), `${path.basename(root)}-external`);
    await fs.mkdir(workspaceUploads, { recursive: true });
    await fs.mkdir(externalUploads, { recursive: true });
    const events = [];
    const watcher = chokidar.watch(root, { ignoreInitial: true });
    watcher.on("all", (event, filePath) => events.push({ event, filePath }));
    await new Promise(resolve => watcher.once("ready", resolve));

    try {
        const watchedFile = path.join(workspaceUploads, "upload-inside.webp");
        await fs.writeFile(watchedFile, "watched");
        for (let attempt = 0; attempt < 20 && !events.some(event => event.filePath === watchedFile); attempt++) {
            await new Promise(resolve => setTimeout(resolve, 25));
        }
        assert.ok(events.some(event => event.filePath === watchedFile), "an in-workspace upload emits a watcher event");

        events.length = 0;
        const externalFile = path.join(externalUploads, "upload-outside.webp");
        await fs.writeFile(externalFile, "outside");
        await new Promise(resolve => setTimeout(resolve, 150));
        assert.equal(events.length, 0, "an upload outside the workspace emits no watcher event");
        await fs.unlink(externalFile);
    } finally {
        await watcher.close();
        await fs.rm(root, { recursive: true, force: true });
        await fs.rm(externalUploads, { recursive: true, force: true });
    }
});

test("development homepage media upload directory resolves outside the project by default", () => {
    if (process.env.NODE_ENV === "production" || process.env.HOMEPAGE_MEDIA_UPLOAD_DIRECTORY) return;
    assert.equal(path.relative(process.cwd(), homepageMediaUploadDirectory).startsWith(".."), true);
    assert.notEqual(homepageMediaUploadDirectory, uploadDirectory);
});
