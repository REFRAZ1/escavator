"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useBookingRefresh } from "../useBookingRefresh";
import { statuses, type BookingStatus, type Decision } from "@/lib/booking-status";

export default function DecisionButtons({ id, status }: { id: string; status: BookingStatus }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState(false);
  useBookingRefresh(() => { if (status === "new" && !pending) router.refresh(); });
  async function decide(value: Decision) {
    setPending(true);
    setNotice("");
    try {
      const res = await fetch("/api/admin/bookings/" + encodeURIComponent(id) + "/decision", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: value }),
      });
      if (res.status === 401) { location.assign("/admin/login"); return; }
      if (!res.ok && res.status !== 409) throw Error();
      const actual = (await res.json()).status as Decision;
      setSaved(true);
      setNotice((res.status === 409 ? "Заявку вже опрацьовано. " : "Збережено. ") + statuses[actual]);
      router.refresh();
    } catch { setNotice("Не вдалося зберегти рішення. Спробуйте ще раз."); }
    finally { setPending(false); }
  }
  return <>
    {status === "new" && !saved && <div className="booking-controls">
      <button className="btn" disabled={pending} onClick={() => void decide("ok")}>Підтвердити</button>
      <button className="admin-exit" disabled={pending} onClick={() => void decide("busy")}>Техніка зайнята</button>
    </div>}
    <div role="status">{pending ? "Збереження…" : notice}</div>
  </>;
}
