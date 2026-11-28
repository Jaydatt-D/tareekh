// Runs once when the Next.js server starts: begin checking for due reminders.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startReminderLoop } = await import("@/server/reminders");
    startReminderLoop();
  }
}
