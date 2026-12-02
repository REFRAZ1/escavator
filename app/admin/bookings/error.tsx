"use client";
export default function BookingsError({ retry }: { retry: () => void }) {
  return <section className="admin-card"><h1>Не вдалося завантажити заявки</h1>
    <button className="admin-exit" onClick={retry}>Спробувати ще раз</button></section>;
}
