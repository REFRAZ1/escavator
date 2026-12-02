import { redirect } from "next/navigation";
import { currentOwner } from "@/lib/admin-http";
import LoginForm from "./LoginForm";

export default async function LoginPage() {
  if (await currentOwner()) redirect("/admin");
  return <section className="admin-card login-card">
    <h1>Вхід до кабінету</h1>
    <LoginForm />
  </section>;
}
