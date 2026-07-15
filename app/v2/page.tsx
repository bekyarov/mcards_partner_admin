import { redirect } from "next/navigation";
import { v2Routes } from "@/lib/v2/routes";

export default function V2Page() {
  redirect(v2Routes.groupAdmin);
}
