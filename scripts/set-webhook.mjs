const [url] = process.argv.slice(2);
const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret } =
  process.env;
if (!token || !secret || !/^https:\/\//.test(url || "")) {
  console.error(
    "Укажіть HTTPS-адресу сайту та заповніть TELEGRAM_BOT_TOKEN і TELEGRAM_WEBHOOK_SECRET.",
  );
  process.exit(1);
}
const response = await fetch(
  "https://api.telegram.org/bot" + token + "/setWebhook",
  {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      url: new URL("/api/telegram", url).href,
      secret_token: secret,
      allowed_updates: ["callback_query"],
    }),
  },
);
const result = await response.json();
if (!result.ok) {
  console.error("Telegram відхилив webhook:", result.description);
  process.exit(1);
}
console.log("Webhook для кнопок диспетчера зареєстровано.");
