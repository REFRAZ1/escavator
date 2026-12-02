export const analyticsSteps = ["open", "conditions", "address", "schedule", "estimate"] as const;
export type AnalyticsStep = typeof analyticsSteps[number];
export const idleLimit = 30 * 60 * 1000;
export const directSource = "Прямий / невідомо";
export const missingSource = "Без даних";
export function campaignLabel(raw: unknown) {
  if (typeof raw !== "string" || raw.length > 512) return "";
  const text = raw.trim().normalize("NFC").toLowerCase();
  if (!/^[\p{L}\p{N}_ .-]+$/u.test(text) || /(?:\d[\s._-]*){7}|(?:\d{1,3}\.){3}\d{1,3}/u.test(text)) return "";
  return text.slice(0,64).trim();
}
export function externalHost(raw: unknown, own: string) {
  if (typeof raw !== "string") return "";
  const host = raw.toLowerCase().replace(/^www\./,"");
  if (host.length > 180 || host === own.toLowerCase().replace(/^www\./,"") ||
      !/^(?:[a-z0-9-]{1,63}\.)+[a-z]{2,24}$/.test(host) || /(?:\d[.-]*){7}|(?:\d{1,3}\.){3}\d{1,3}/.test(host)) return "";
  return host;
}
const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Kyiv", year:"numeric", month:"2-digit", day:"2-digit" });
export function kyivDay(time: number | string) { return dayFormat.format(new Date(time)); }
