import { redirect } from "next/navigation";
import { MobileShell } from "@/components/mobile-shell";
import { requireMember } from "@/lib/auth/session";
import { memberNotifications } from "@/lib/notifications";
import { fileUrl } from "@/lib/storage";

export default async function PwaLayout({ children, params }: LayoutProps<"/o/[slug]/app">) {
  const { slug } = await params;
  const { org, member } = await requireMember(slug);
  if (member.mustChangePin) redirect(`/o/${slug}/app/pin`);
  const notifications = await memberNotifications(org, member);
  return (
    <MobileShell base={`/o/${slug}/app`} orgName={org.name} logo={fileUrl(org.logoFileId)} notifications={notifications} notifyScope={`member-${org.id}-${member.id}`}>
      {children}
    </MobileShell>
  );
}
