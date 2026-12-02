export const statuses = { new: "Нова", ok: "Підтверджено", busy: "Техніка зайнята" } as const;
export type BookingStatus = keyof typeof statuses;
export type Decision = Exclude<BookingStatus, "new">;
export const notices: Record<string, string> = {
  demo: "Деморежим", queued: "Очікує доставки", sending: "Надсилається", sent: "Доставлено",
};
export const missing = "Не вказано";
const kyivTime = new Intl.DateTimeFormat("uk-UA", {
  timeZone: "Europe/Kyiv", dateStyle: "short", timeStyle: "short",
});
export function receivedAt(value: string) {
  const instant = new Date(value);
  return Number.isFinite(+instant) ? kyivTime.format(instant) : missing;
}
