export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const state = globalThis as typeof globalThis & {
      analyticsTimer?: ReturnType<typeof setInterval>;
      gruntTimer?: ReturnType<typeof setInterval>;
      callbackPolling?: boolean;
    };
    if (!state.analyticsTimer) {
      const { compactAnalytics } = await import("./lib/analytics-store");
      const compact = () => {
        try { compactAnalytics(); } catch { console.error("Не вдалося оновити денні агрегати аналітики."); }
      };
      state.analyticsTimer = setInterval(compact, 24 * 60 * 60 * 1000);
      state.analyticsTimer.unref();
      compact();
    }
    if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) return;
    if (process.env.NODE_ENV === "development" && process.env.TELEGRAM_LOCAL_POLLING === "1" && !state.callbackPolling) {
      state.callbackPolling = true;
      const { startCallbackPolling } = await import("./lib/telegram-callbacks");
      startCallbackPolling();
    }
    if (state.gruntTimer) return;
    const { drain } = await import("./lib/telegram");
    const run = () => {
      void drain().catch(() =>
        console.error("Не вдалося прочитати чергу заявок."),
      );
    };
    state.gruntTimer = setInterval(run, 30000);
    state.gruntTimer.unref();
    run();
  }
}
