import express from "express";

/** Mount all local directories that back the stable /uploads/products URL. */
export function mountProductImageStaticDirectories(app, directories) {
    for (const directory of [...new Set(directories.filter(Boolean))]) {
        app.use("/uploads/products", express.static(directory, {
            maxAge: "7d",
            immutable: true
        }));
    }
}
