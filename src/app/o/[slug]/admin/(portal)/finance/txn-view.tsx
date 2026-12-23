// The "View" pop-up of an income or expense entry: everything recorded about it.
import Link from "next/link";
import { Eye, Paperclip } from "lucide-react";
import { DeactivatedTag } from "@/components/deactivated";
import { Modal } from "@/components/client-bits";
import { Avatar, DL, Pill } from "@/components/ui";
import { fmtDate, fmtDateTime, inr } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import type { Prisma } from "@/generated/prisma/client";

const SOURCE_LABEL: Record<string, string> = { MEMBERSHIP_FEE: "Membership fee", EVENT: "Event", CONTRIBUTION: "Contribution" };

export type TxnRow = Prisma.TransactionGetPayload<{ include: { category: true; subCategory: true; member: { select: { id: true; name: true; membershipCode: true; photoFileId: true } } } }>;

export function TxnView({ r, mode, memberHref }: { r: TxnRow; mode: string; memberHref?: string }) {
  const inc = r.type === "INCOME";
  const m = r.member;
  const who = m ? `${m.membershipCode} – ${m.name}` : r.party;
  return (
    <Modal wide trigger={<Eye className="h-4 w-4" />} triggerTitle="View" title={`${inc ? "Income" : "Expense"} ${r.refNo}`} triggerClass="rounded-lg p-1.5 text-brand-600 hover:bg-brand-50">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 p-3.5 ring-1 ring-line/60">
          {m && <Avatar src={fileUrl(m.photoFileId)} name={m.name} size={44} />}
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">{inc ? "Received from" : "Paid to"}</p>
            {m && memberHref ? (
              <Link href={memberHref} className="block break-words font-bold text-ink hover:text-brand-600">
                {who}
              </Link>
            ) : (
              <p className="break-words font-bold text-ink">{who}</p>
            )}
          </div>
          <p className={`text-xl font-extrabold ${inc ? "text-emerald-700" : "text-rose-600"}`}>{inr(r.amount)}</p>
        </div>
        <DL
          items={[
            [inc ? "Receipt number" : "Voucher number", r.refNo],
            ["Date", fmtDate(r.date)],
            ["Category", r.category.name],
            ["Sub category", r.subCategory?.name],
            ["Payment mode", mode],
            ...(inc ? ([["Received by", r.receivedBy ?? "Directly by the club"]] as [string, string][]) : []),
            ["Recorded in", r.account === "CASH" ? "Money in Hand" : "Bank"],
            ...(inc ? ([["Member", m ? "Yes" : "No"]] as [string, string][]) : []),
            ["Added", r.source === "MANUAL" ? "By hand" : `From a payment: ${SOURCE_LABEL[r.source].toLowerCase()}`],
            ["Recorded by", r.createdBy],
            ["Recorded on", fmtDateTime(r.createdAt)],
            ["Status", r.deactivatedAt ? <DeactivatedTag key="off" at={r.deactivatedAt} /> : <Pill key="on" tone="green">Active</Pill>],
            [
              "Attachment",
              r.attachmentFileId ? (
                <a key="file" href={fileUrl(r.attachmentFileId)!} target="_blank" className="inline-flex items-center gap-1.5 text-brand-600 hover:underline">
                  <Paperclip className="h-4 w-4" /> Open
                </a>
              ) : null,
            ],
          ]}
        />
        <div>
          <p className="text-xs font-medium text-muted">Description</p>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink">{r.description || "—"}</p>
        </div>
      </div>
    </Modal>
  );
}
