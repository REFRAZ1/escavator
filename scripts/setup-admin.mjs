import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { database } from "../lib/db.ts";
import { setOwner } from "../lib/admin-auth.ts";

if (!process.stdin.isTTY) {
  console.error("Запустіть команду в інтерактивному терміналі.");
  process.exit(1);
}

let hidden = false;
const output = new Writable({
  write(chunk, encoding, callback) {
    if (!hidden) process.stdout.write(chunk, encoding);
    callback();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: true });
rl.on("SIGINT", () => process.exit(130));
async function secret(prompt) {
  process.stdout.write(prompt);
  hidden = true;
  try { return await rl.question(""); }
  finally { hidden = false; process.stdout.write("\n"); }
}

try {
  const exists = database().prepare("SELECT id FROM admin_owner").get();
  if (exists && !process.argv.includes("--reset"))
    throw Error("Власник уже існує. Для заміни пароля й завершення всіх сеансів додайте --reset.");
  const login = await rl.question("Логін власника: ");
  const password = await secret("Пароль (від 12 символів): ");
  if (password !== await secret("Повторіть пароль: ")) throw Error("Паролі відрізняються.");
  await setOwner(login, password, process.argv.includes("--reset"));
  console.log("Доступ налаштовано. Відкрийте /admin.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rl.close();
}
