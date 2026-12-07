// Dedicated entry point for the isolated analytics test server.
// This avoids relying on nodemon forwarding custom CLI arguments.
process.argv.push("--analytics-test");
await import("../server.js");
