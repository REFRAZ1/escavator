"use client";
import { useState, type FormEvent } from "react";

export default function LoginForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: form.get("login"), password: form.get("password") }),
      });
      if (res.ok) { window.location.replace("/admin"); return; }
      setError(res.status === 429 ? "Забагато спроб. Спробуйте через 10 хвилин." :
        res.status === 401 ? "Перевірте логін і пароль." : "Не вдалося увійти. Спробуйте ще раз.");
    } catch { setError("Перевірте з’єднання та повторіть спробу."); }
    setBusy(false);
  }
  return <form className="admin-form" onSubmit={submit}>
    <label>Логін<input name="login" autoComplete="username" maxLength={80} required /></label>
    <label>Пароль<input name="password" type="password" autoComplete="current-password" maxLength={256} required /></label>
    {error && <p role="alert" className="admin-error">{error}</p>}
    <button className="btn orange" disabled={busy}>{busy ? "Входимо…" : "Увійти"}</button>
  </form>;
}
