import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/get-session";

export default async function CardholderAppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/");

  return children;
}
