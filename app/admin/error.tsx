"use client";
export default function AdminError({retry}:{retry:()=>void}) {
  return <section className="admin-card"><h1>Не вдалося завантажити кабінет</h1><button className="admin-exit" onClick={retry}>Спробувати ще раз</button></section>;
}
