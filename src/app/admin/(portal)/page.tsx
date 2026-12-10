import { redirect } from "next/navigation";

export default function SuperHome() {
  redirect("/admin/organizations");
}
