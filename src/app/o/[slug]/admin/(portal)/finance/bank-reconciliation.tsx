import { Ban, Download, FileSpreadsheet, Landmark, Upload } from "lucide-react";
import { FilesDrop, Modal } from "@/components/client-bits";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { ActionForm, InlineAction, SubmitButton } from "@/components/form";
import { Pagination, paginate, sp, type SP } from "@/components/list-tools";
import { Card, CardHeader, EmptyState, Field, IconTile, Input, Pill, Table, Td, Textarea, Th } from "@/components/ui";
import { db } from "@/lib/db";
import { ONLY_DEACTIVATED } from "@/lib/deactivate";
import { cn, fmtDate, inr, todayUTC, toNum } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { deleteBankReconciliation, uploadBankReconciliation } from "@/server/bank";

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Finance › Bank Reconciliation: upload statements; the latest upload sets "Total in Bank" on the Finance page. */
export async function BankReconciliationSection({ slug, orgId, q, canAdd, canDelete }: { slug: string; orgId: number; q: SP; canAdd: boolean; canDelete: boolean }) {
  const off = showingDeactivated(q);
  const order = [{ createdAt: "desc" as const }, { id: "desc" as const }];
  // "Total in Bank" always comes from the latest active statement, also while the list shows deactivated ones
  const [latest, rows, offCount] = await Promise.all([
    db.bankReconciliation.findFirst({ where: { orgId }, orderBy: order }),
    db.bankReconciliation.findMany({ where: { orgId, ...(off ? ONLY_DEACTIVATED : {}) }, orderBy: order }),
    db.bankReconciliation.count({ where: { orgId, ...ONLY_DEACTIVATED } }),
  ]);
  const base = `/o/${slug}/admin/finance`;
  const keep = { fy: sp(q, "fy"), from: sp(q, "from"), to: sp(q, "to") };
  const pg = paginate(rows, q, 8, "bpage");
  const files = await db.fileAsset.findMany({ where: { id: { in: pg.items.map((r) => r.fileId) } }, select: { id: true, originalName: true } });
  const fileName = new Map(files.map((f) => [f.id, f.originalName]));

  const uploadForm = (
    <Modal
      title="Upload Bank Reconciliation Statement"
      trigger={
        <>
          <Upload className="h-4 w-4" /> Upload Statement
        </>
      }>
      <ActionForm action={uploadBankReconciliation.bind(null, slug)} className="space-y-4" closeOnSuccess resetOnSuccess>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Statement Date" required hint="The date the bank balance is reconciled to.">
            <Input type="date" name="statementDate" required max={isoDay(todayUTC())} defaultValue={isoDay(todayUTC())} />
          </Field>
          <Field label="Balance as per Statement (₹)" required hint="Becomes “Total in Bank”.">
            <Input type="number" name="bankBalance" step="0.01" required placeholder="0.00" />
          </Field>
        </div>
        <Field label="Bank / Account">
          <Input name="bankName" maxLength={120} placeholder="e.g. SBI Savings ••••4821" />
        </Field>
        <Field label="Statement File" required>
          <FilesDrop name="statement" accept=".pdf,.xls,.xlsx,.csv,.jpg,.jpeg,.png,.webp" hint="PDF, Excel, CSV, JPG or PNG · max 10 MB" optimize="bank-reconciliation" />
        </Field>
        <Field label="Notes">
          <Textarea name="notes" rows={2} maxLength={500} placeholder="Optional remarks, e.g. uncleared cheques" />
        </Field>
        <div className="flex justify-end">
          <SubmitButton>
            <Upload className="h-4 w-4" /> Upload Statement
          </SubmitButton>
        </div>
      </ActionForm>
    </Modal>
  );

  return (
    <Card id="bank-reconciliation" className="scroll-mt-4">
      <CardHeader
        title="Bank Reconciliation"
        action={
          canAdd || canDelete ? (
            <div className="no-print flex flex-wrap items-center gap-2">
              {canDelete && <DeactivatedToggle base={base} showing={off} count={offCount} keep={keep} />}
              {canAdd && !off && uploadForm}
            </div>
          ) : undefined
        }
      />
      {off && <DeactivatedBanner what="statements" base={base} keep={keep} />}
      <div className="p-4">
        {/* current figure */}
        <div className={cn("mb-4 flex flex-wrap items-center gap-4 rounded-2xl p-4 ring-1 ring-inset", latest ? "bg-gradient-to-r from-sky-50 to-white ring-sky-100" : "bg-slate-50 ring-line")}>
          <IconTile icon={Landmark} tone={latest ? "sky" : "slate"} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Total in Bank</p>
            {latest ? (
              <>
                <p className="text-2xl font-extrabold tracking-tight text-ink">{inr(latest.bankBalance, { decimals: true })}</p>
                <p className="text-xs text-muted">
                  As per statement dated {fmtDate(latest.statementDate)}
                  {latest.bankName && ` · ${latest.bankName}`} · uploaded {fmtDate(latest.createdAt)}
                  {latest.uploadedBy && ` by ${latest.uploadedBy}`}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted">No statement uploaded yet. Upload the latest bank reconciliation statement to set Total in Bank.</p>
            )}
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState icon={FileSpreadsheet} title={off ? "No deactivated statements" : "No bank reconciliation statements"} text={off ? undefined : "Each upload is kept here; the most recent one sets Total in Bank."} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Statement Date</Th>
                <Th>Bank / Account</Th>
                <Th className="text-right">Balance as per Statement</Th>
                <Th>Statement</Th>
                <Th>Uploaded</Th>
                <Th>Notes</Th>
                {canDelete && <Th className="no-print text-right">Actions</Th>}
              </tr>
            </thead>
            <tbody>
              {pg.items.map((r) => {
                const current = r.id === latest?.id;
                return (
                  <tr key={r.id}>
                    <Td className="font-semibold">
                      <span className="flex items-center gap-2">
                        {fmtDate(r.statementDate)}
                        {current && <Pill tone="green">Current</Pill>}
                        {off && <DeactivatedTag at={r.deactivatedAt} />}
                      </span>
                    </Td>
                    <Td>{r.bankName || <span className="text-muted">—</span>}</Td>
                    <Td className={cn("text-right font-bold tabular-nums", toNum(r.bankBalance) < 0 && "text-rose-600")}>{inr(r.bankBalance, { decimals: true })}</Td>
                    <Td>
                      <a href={`${fileUrl(r.fileId)}?download`} className="inline-flex max-w-[220px] items-center gap-1.5 font-medium text-brand-600 hover:underline">
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{fileName.get(r.fileId) ?? "Download"}</span>
                      </a>
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted">
                      {fmtDate(r.createdAt)}
                      {r.uploadedBy && <div>{r.uploadedBy}</div>}
                    </Td>
                    <Td className="max-w-[240px] text-xs text-muted">{r.notes || "—"}</Td>
                    {canDelete && (
                      <Td className="no-print text-right">
                        {off ? (
                          <ReactivateButton slug={slug} kind="bank" id={r.id} compact />
                        ) : (
                          <InlineAction
                            action={deleteBankReconciliation.bind(null, slug)}
                            hidden={{ id: r.id }}
                            confirm={
                              current
                                ? `Deactivate the current statement of ${fmtDate(r.statementDate)}? Total in Bank will fall back to the previous upload. The statement is kept, with its file, and you can reactivate it later.`
                                : `Deactivate the statement of ${fmtDate(r.statementDate)}? It is kept, with its file, and you can reactivate it later.`
                            }
                            btn="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                            title="Deactivate statement">
                            <Ban className="h-4 w-4" />
                          </InlineAction>
                        )}
                      </Td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </div>
      {pg.total > pg.size && <Pagination base={base} params={q} total={pg.total} page={pg.page} size={pg.size} param="bpage" noun="statements" />}
    </Card>
  );
}
