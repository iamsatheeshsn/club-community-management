import { KeyRound } from "lucide-react";
import { PinForm } from "@/components/auth-ui";
import { IconTile } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { changeMemberPin } from "@/server/auth";

export const metadata = { title: "Set PIN" };

export default async function PinPage({ params }: PageProps<"/o/[slug]/app/pin">) {
  const { slug } = await params;
  const { member } = await requireMember(slug);
  return (
    <div className="min-h-dvh bg-slate-100">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-white px-6 shadow-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <IconTile icon={KeyRound} tone="blue" size="lg" />
          <h1 className="mt-4 text-xl font-bold text-navy-900">{member.mustChangePin ? "Set your new PIN" : "Change PIN"}</h1>
          <p className="mt-1 text-sm text-muted">Hi {member.name.split(" ")[0]}, choose a 4–6 digit PIN you will use to login.</p>
        </div>
        <PinForm action={changeMemberPin} />
      </div>
    </div>
  );
}
