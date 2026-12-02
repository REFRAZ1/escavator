import Home from "@/components/Home";
import { catalog } from "@/lib/fleet";
export const dynamic = "force-dynamic";
export default function Page() { return <Home catalog={catalog()} />; }
