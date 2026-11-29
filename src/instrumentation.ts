// Runs once when the Next.js server starts. The Node-only boot code
// (database, background loops) lives in instrumentation-node.ts.

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { boot } = await import("./instrumentation-node");
    await boot();
  }
}
