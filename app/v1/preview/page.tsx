import { redirect } from "next/navigation";

export default function PreviewRedirectPage() {
  redirect("/v1/live");
}
