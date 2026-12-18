import Link from "next/link";
import { Pencil, Plus, Power, ShieldCheck, Trash2 } from "lucide-react";
import { ActionForm, InlineAction, SubmitButton } from "@/components/form";
import { sp, Tabs, Pagination, paginate, type SP } from "@/components/list-tools";
import { ChangePasswordForm } from "@/components/password-form";
import { Avatar, Card, CardHeader, Field, Input, LinkButton, Notice, PageHeader, Pill, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fyRange } from "@/lib/domain";
import { addMonths, dateInput, todayUTC } from "@/lib/format";
import { normalizePermissions, permissionSummary } from "@/lib/permissions";
import { fileUrl } from "@/lib/storage";
import { ensureDesignations } from "@/lib/designations";
import { changeOrgPassword } from "@/server/auth";
import { addCategory, deleteCategory, deleteOrgUser, saveOpeningBalance, saveOrgProfile, toggleOrgUser } from "@/server/settings";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ params, searchParams }: PageProps<"/o/[slug]/admin/settings">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, user, can, isAdmin } = await requireOrgAdmin(slug);
  const base = `/o/${slug}/admin/settings`;
  // every tab needs its own view permission; "My Account" is always there
  const tabs = [
    { key: "profile", label: "Organization", show: can("settings:view") },
    { key: "users", label: "Admin Users", show: can("users:view") },
    { key: "categories", label: "Master Data", show: can("masterdata:view") },
    { key: "finance", label: "Opening Balance", show: can("settings:view") },
    { key: "account", label: "My Account", show: true },
  ].filter((t) => t.show);
  const asked = sp(q, "tab");
  const tab = tabs.find((t) => t.key === asked)?.key ?? tabs[0].key;

  return (
    <>
      <PageHeader title="Settings" subtitle="Organization profile, admin access and configuration.">
        <Tabs items={tabs.map((t) => ({ href: `${base}?tab=${t.key}`, label: t.label, active: tab === t.key }))} />
      </PageHeader>

      {tab === "profile" && (
        <Card className="p-5">
          {!can("settings:edit") && <div className="mb-4"><Notice tone="amber">You can view these settings but not change them.</Notice></div>}
          <ProfileForm
            action={saveOrgProfile.bind(null, slug)}
            readOnly={!can("settings:edit")}
            v={{
              name: org.name,
              regNo: org.regNo ?? "",
              tagline: org.tagline ?? "",
              upiId: org.upiId ?? "",
              upiPayeeName: org.upiPayeeName ?? "",
              fyStartMonth: org.fyStartMonth,
              ledgerVisibleToMembers: org.ledgerVisibleToMembers,
              logo: fileUrl(org.logoFileId),
              banner: fileUrl(org.bannerFileId),
            }}
          />
        </Card>
      )}

      {tab === "users" && <UsersTab slug={slug} orgId={org.id} meId={user.id} isAdmin={isAdmin} perm={{ create: can("users:create"), edit: can("users:edit"), del: can("users:delete") }} q={q} />}
      {tab === "categories" && <CategoriesTab slug={slug} orgId={org.id} canAdd={can("masterdata:create")} canDelete={can("masterdata:delete")} q={q} />}
      {tab === "finance" && <OpeningTab slug={slug} org={org} canEdit={can("settings:edit")} />}

      {tab === "account" && (
        <Card>
          <CardHeader title={`My Account – ${user.name}`} />
          <div className="p-4">
            <p className="mb-4 text-sm text-muted">
              Username <b>@{user.username}</b> · Access <b>{permissionSummary(normalizePermissions(user.permissions))}</b>
            </p>
            <ChangePasswordForm action={changeOrgPassword} />
          </div>
        </Card>
      )}
    </>
  );
}

async function UsersTab({ slug, orgId, meId, isAdmin, perm, q }: { slug: string; orgId: number; meId: number; isAdmin: boolean; perm: { create: boolean; edit: boolean; del: boolean }; q: SP }) {
  const users = await db.orgUser.findMany({ where: { orgId }, orderBy: { id: "asc" } });
  const pg = paginate(users, q, 10, "upage");
  const base = `/o/${slug}/admin/settings/users`;
  return (
    <Card>
      <CardHeader
        title="Admin Users"
        action={
          perm.create && (
            <LinkButton href={`${base}/new`}>
              <Plus className="h-4 w-4" /> Add Admin User
            </LinkButton>
          )
        }
      />
      <div className="p-4">
        <p className="mb-4 text-xs text-muted">
          Each admin user has their own permissions (View, Create, Edit, Delete per feature). Menus, buttons and the server all follow them. <b>Full access</b> users are organization administrators.
        </p>
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Username</Th>
              <Th>Mobile</Th>
              <Th>Access</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {pg.items.map((u) => {
              const p = normalizePermissions(u.permissions);
              const full = p === null;
              const touchable = u.id !== meId && (isAdmin || !full);
              return (
                <tr key={u.id}>
                  <Td className="font-semibold">
                    <span className="flex items-center gap-2.5">
                      <Avatar src={fileUrl(u.photoFileId)} name={u.name} size={32} />
                      {u.name} {u.id === meId && <Pill tone="blue">You</Pill>}
                    </span>
                  </Td>
                  <Td>@{u.username}</Td>
                  <Td className="text-muted">{u.mobile ?? "–"}</Td>
                  <Td>
                    {full ? (
                      <Pill tone="green">
                        <ShieldCheck className="mr-1 inline h-3 w-3" />
                        Full access
                      </Pill>
                    ) : (
                      <span className="text-xs">{permissionSummary(p)}</span>
                    )}
                  </Td>
                  <Td>{u.isActive ? <Pill tone="green">Active</Pill> : <Pill tone="red">Disabled</Pill>}</Td>
                  <Td>
                    <div className="flex justify-end gap-1.5">
                      {perm.edit && (u.id === meId || isAdmin || !full) && (
                        <Link href={`${base}/${u.id}`} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="Edit">
                          <Pencil className="h-4 w-4" />
                        </Link>
                      )}
                      {perm.edit && touchable && (
                        <InlineAction action={toggleOrgUser.bind(null, slug)} hidden={{ id: u.id }} confirm={u.isActive ? `Disable ${u.name}? They will not be able to sign in.` : `Enable ${u.name}?`}>
                          <button className={`rounded-lg p-2 ${u.isActive ? "text-amber-600 hover:bg-amber-50" : "text-emerald-600 hover:bg-emerald-50"}`} title={u.isActive ? "Disable" : "Enable"}>
                            <Power className="h-4 w-4" />
                          </button>
                        </InlineAction>
                      )}
                      {perm.del && touchable && (
                        <InlineAction action={deleteOrgUser.bind(null, slug)} hidden={{ id: u.id }} confirm={`Delete admin user ${u.name}? This cannot be undone.`}>
                          <button className="rounded-lg p-2 text-rose-600 hover:bg-rose-50" title="Delete">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </InlineAction>
                      )}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </div>
      <Pagination base={`/o/${slug}/admin/settings`} params={q} total={pg.total} page={pg.page} size={pg.size} param="upage" noun="admin users" />
    </Card>
  );
}

async function CategoriesTab({ slug, orgId, canAdd, canDelete, q }: { slug: string; orgId: number; canAdd: boolean; canDelete: boolean; q: SP }) {
  const [memberCats, finCats, designations, desigUse] = await Promise.all([
    db.memberCategory.findMany({ where: { orgId }, orderBy: { name: "asc" }, include: { _count: { select: { members: true } } } }),
    db.financeCategory.findMany({ where: { orgId }, orderBy: { name: "asc" }, include: { _count: { select: { transactions: true } } } }),
    ensureDesignations(orgId),
    db.committeeMember.groupBy({ by: ["designation"], where: { committee: { orgId } }, _count: true }),
  ]);
  const groups = [
    { kind: "MEMBER", title: "Member Categories", hint: "Used for notice audiences and member filters", items: memberCats.map((c) => ({ id: c.id, name: c.name, count: c._count.members, locked: false })) },
    { kind: "INCOME", title: "Income Categories", hint: "Categories in use cannot be deleted", items: finCats.filter((c) => c.type === "INCOME").map((c) => ({ id: c.id, name: c.name, count: c._count.transactions, locked: c._count.transactions > 0 })) },
    { kind: "EXPENSE", title: "Expense Categories", hint: "Categories in use cannot be deleted", items: finCats.filter((c) => c.type === "EXPENSE").map((c) => ({ id: c.id, name: c.name, count: c._count.transactions, locked: c._count.transactions > 0 })) },
    { kind: "DESIGNATION", title: "Committee Designations", hint: "Choices for a member's role in a committee", items: designations.map((d) => ({ id: d.id, name: d.name, count: desigUse.find((u) => u.designation === d.name)?._count ?? 0, locked: false })) },
  ];
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {groups.map((g) => (
        <Card key={g.kind}>
          <CardHeader title={g.title} />
          <div className="space-y-3 p-4">
            <p className="text-xs text-muted">{g.hint}</p>
            {canAdd && (
              <ActionForm action={addCategory.bind(null, slug)} resetOnSuccess className="flex gap-2">
                <input type="hidden" name="kind" value={g.kind} />
                <Input name="name" placeholder={g.kind === "DESIGNATION" ? "New designation" : "New category"} required maxLength={g.kind === "DESIGNATION" ? 60 : 80} />
                <SubmitButton size="md" variant="soft">
                  <Plus className="h-4 w-4" />
                </SubmitButton>
              </ActionForm>
            )}
            <ul className="divide-y divide-line">
              {paginate(g.items, q, 8, `p${g.kind}`).items.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2 text-sm">
                  <span>
                    {c.name} <span className="text-xs text-muted">({c.count})</span>
                  </span>
                  {canDelete && !c.locked && (
                    <InlineAction action={deleteCategory.bind(null, slug)} hidden={{ id: c.id, kind: g.kind }} confirm={`Delete “${c.name}”?`}>
                      <button className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50" title="Delete">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </InlineAction>
                  )}
                </li>
              ))}
            </ul>
          </div>
          {(() => {
            const pg = paginate(g.items, q, 8, `p${g.kind}`);
            return <Pagination base={`/o/${slug}/admin/settings`} params={q} total={pg.total} page={pg.page} size={pg.size} param={`p${g.kind}`} noun={g.kind === "DESIGNATION" ? "designations" : "categories"} />;
          })()}
        </Card>
      ))}
    </div>
  );
}

async function OpeningTab({ slug, org, canEdit }: { slug: string; org: { id: number; fyStartMonth: number }; canEdit: boolean }) {
  const cur = fyRange(todayUTC(), org.fyStartMonth);
  const years = [fyRange(addMonths(cur.start, -12), org.fyStartMonth), cur, fyRange(addMonths(cur.start, 12), org.fyStartMonth)];
  const stored = await db.openingBalance.findMany({ where: { orgId: org.id } });
  const get = (d: Date) => stored.find((s) => s.fyStart.getTime() === d.getTime());
  return (
    <Card>
      <CardHeader title="Opening Balances" />
      <div className="space-y-4 p-4">
        <Notice>
          Set the bank and cash balance at the start of a financial year. If a year has no opening balance, it is carried forward automatically from the previous year&apos;s transactions.
        </Notice>
        <div className="grid gap-4 lg:grid-cols-3">
          {years.map((y) => {
            const ob = get(y.start);
            return (
              <div key={y.key} className="rounded-2xl border border-line p-4">
                <p className="mb-3 font-semibold">
                  FY {y.label} {y.key === cur.key && <Pill tone="blue">Current</Pill>}
                </p>
                <ActionForm action={saveOpeningBalance.bind(null, slug)} className="space-y-3">
                  <fieldset disabled={!canEdit} className="space-y-3">
                    <input type="hidden" name="fyStart" value={dateInput(y.start)} />
                    <Field label="Balance in Bank (₹)">
                      <Input name="bank" type="number" step="0.01" min="0" defaultValue={ob ? ob.bank.toString() : ""} placeholder={ob ? "" : "Carried forward"} required />
                    </Field>
                    <Field label="Cash in Hand (₹)">
                      <Input name="cash" type="number" step="0.01" min="0" defaultValue={ob ? ob.cash.toString() : ""} placeholder={ob ? "" : "Carried forward"} required />
                    </Field>
                    {canEdit && <SubmitButton variant="soft" className="w-full">Save</SubmitButton>}
                  </fieldset>
                </ActionForm>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
