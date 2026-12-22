import { MobileTitle } from "@/components/mobile-shell";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dateInput, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { updateMyProfile } from "@/server/member-profile";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Edit Profile" };

export default async function EditProfile({ params }: PageProps<"/o/[slug]/app/profile/edit">) {
  const { slug } = await params;
  const { member: m } = await requireMember(slug);
  const category = m.categoryId ? await db.memberCategory.findUnique({ where: { id: m.categoryId }, select: { name: true } }) : null;
  const s = (v: string | null) => v ?? "";
  return (
    <>
      <MobileTitle title="Edit Profile" back={`/o/${slug}/app/profile`} subtitle="Your club sees the changes right away" />
      <ProfileForm
        action={updateMyProfile.bind(null, slug)}
        cancelHref={`/o/${slug}/app/profile`}
        version={m.updatedAt.toISOString()}
        photo={fileUrl(m.photoFileId)}
        today={dateInput(todayUTC())}
        readOnly={{ code: m.membershipCode, mobile: m.mobile, category: category?.name ?? null }}
        values={{
          name: m.name,
          nickname: s(m.nickname),
          dob: dateInput(m.dob),
          gender: s(m.gender),
          bloodGroup: s(m.bloodGroup),
          maritalStatus: s(m.maritalStatus),
          spouseName: s(m.spouseName),
          children: m.children?.toString() ?? "",
          whatsapp: s(m.whatsapp),
          email: s(m.email),
          address: s(m.address),
          locality: s(m.locality),
          emergencyContactName: s(m.emergencyContactName),
          emergencyContactNumber: s(m.emergencyContactNumber),
          occupation: s(m.occupation),
          company: s(m.company),
          qualification: s(m.qualification),
          skills: s(m.skills),
          medicalCondition: s(m.medicalCondition),
          allergy: s(m.allergy),
          medication: s(m.medication),
        }}
      />
    </>
  );
}
