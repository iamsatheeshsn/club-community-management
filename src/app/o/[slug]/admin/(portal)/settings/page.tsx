import { Pencil, Plus, Power, Trash2 } from "lucide-react";
import { ActionForm, InlineAction, SubmitButton } from "@/components/form";
import { Modal } from "@/components/client-bits";
import { sp, Tabs, Pagination, paginate, type SP } from "@/components/list-tools";
import { ChangePasswordForm } from "@/components/password-form";
import { Avatar, Card, CardHeader, Field, Input, Notice, PageHeader, Pill, Select, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fyRange } from "@/lib/domain";
import { addMonths, dateInput, todayUTC } from "@/lib/format";
import { ROLE_LABELS, type OrgRoleName } from "@/lib/permissions";
import { fileUrl } from "@/lib/storage";
import { changeOrgPassword } from "@/server/auth";
import { addCategory, deleteCategory, saveOpeningBalance, saveOrgProfile, saveOrgUser, toggleOrgUser } from "@/server/settings";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Settings" };

function UserForm({ slug, u }: { slug: string; u?: { id: number; name: string; username: string; role: string } }) {
  return (
    <ActionForm action={saveOrgUser.bind(null, slug)} className="space-y-4" closeOnSuccess={!!u}>
      {u && <input type="hidden" name="id" value={u.id} />}
      <Field label="Full Name" required>
        <Input name="name" defaultValue={u?.name} required />
      </Field>
      <Field label="Username" required>
        <Input name="username" defaultValue={u?.username} required />
      </Field>
      <Field label="Role" required>
        <Select name="role" defaultValue={u?.role ?? "SECRETARY"}>
          {Object.entries(ROLE_LABELS).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={u ? "New Password (optional)" : "Password"} required={!u} hint="At least 8 characters">
        <Input name="password" type="text" minLength={8} required={!u} />
      </Field>
      <SubmitButton className="w-full">{u ? "Save Changes" : "Create User"}</SubmitButton>
    </ActionForm>
  );
}

export default async function SettingsPage({ params, searchParams }: PageProps<"/o/[slug]/admin/settings">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, user, can } = await requireOrgAdmin(slug);
  const tab = sp(q, "tab") ?? "profile";
  const base = `/o/${slug}/admin/settings`;
  const tabs = [
    { key: "profile", label: "Organization" },
    { key: "users", label: "Admin Users" },
    { key: "categories", label: "Categories" },
    { key: "finance", label: "Opening Balance" },
    { key: "account", label: "My Account" },
  ];

  return (
    <>
      <PageHeader title="Settings" subtitle="Organization profile, admin access and configuration.">
        <Tabs items={tabs.map((t) => ({ href: `${base}?tab=${t.key}`, label: t.label, active: tab === t.key }))} />
      </PageHeader>

      {tab === "profile" && (
        <Card className="p-5">
          {!can("settings:write") && <div className="mb-4"><Notice tone="amber">Only an Organization Admin can change these settings.</Notice></div>}
          <ProfileForm
            action={saveOrgProfile.bind(null, slug)}
            readOnly={!can("settings:write")}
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

      {tab === "users" && <UsersTab slug={slug} orgId={org.id} meId={user.id} canEdit={can("users:write")} q={q} />}
      {tab === "categories" && <CategoriesTab slug={slug} orgId={org.id} canEdit={can("settings:write")} q={q} />}
      {tab === "finance" && <OpeningTab slug={slug} org={org} canEdit={can("finance:write")} />}

      {tab === "account" && (
        <Card>
          <CardHeader title={`My Account – ${user.name}`} />
          <div className="p-4">
            <p className="mb-4 text-sm text-muted">
              Username <b>@{user.username}</b> · Role <b>{ROLE_LABELS[user.role as OrgRoleName]}</b>
            </p>
            <ChangePasswordForm action={changeOrgPassword} />
          </div>
        </Card>
      )}
    </>
  );
}

async function UsersTab({ slug, orgId, meId, canEdit, q }: { slug: string; orgId: number; meId: number; canEdit: boolean; q: SP }) {
  const users = await db.orgUser.findMany({ where: { orgId }, orderBy: { id: "asc" } });
  const pg = paginate(users, q, 10, "upage");
  return (
    <Card>
      <CardHeader
        title="Admin Users"
        action={
          canEdit && (
            <Modal title="Add Admin User" trigger={<><Plus className="h-4 w-4" /> Add User</>}>
              <UserForm slug={slug} />
            </Modal>
          )
        }
      />
      <div className="p-4">
        <div className="mb-4 grid gap-2 text-xs text-muted sm:grid-cols-2">
          <p><b>Organization Admin</b> – full access including settings and users.</p>
          <p><b>Treasurer</b> – finance, membership fees and event payments.</p>
          <p><b>Secretary</b> – members, notices, committees, meetings and events.</p>
          <p><b>Viewer</b> – read-only access.</p>
        </div>
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Username</Th>
              <Th>Role</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {pg.items.map((u) => (
              <tr key={u.id}>
                <Td className="font-semibold">
                  <span className="flex items-center gap-2.5">
                    <Avatar src={fileUrl(u.photoFileId)} name={u.name} size={32} />
                    {u.name} {u.id === meId && <Pill tone="blue">You</Pill>}
                  </span>
                </Td>
                <Td>@{u.username}</Td>
                <Td>{ROLE_LABELS[u.role as OrgRoleName]}</Td>
                <Td>{u.isActive ? <Pill tone="green">Active</Pill> : <Pill tone="red">Disabled</Pill>}</Td>
                <Td>
                  {canEdit && (
                    <div className="flex justify-end gap-1.5">
                      <Modal title={`Edit ${u.name}`} triggerClass="rounded-lg p-2 text-brand-600 hover:bg-brand-50" trigger={<Pencil className="h-4 w-4" />}>
                        <UserForm slug={slug} u={u} />
                      </Modal>
                      {u.id !== meId && (
                        <InlineAction action={toggleOrgUser.bind(null, slug)} hidden={{ id: u.id }} confirm={u.isActive ? `Disable ${u.name}?` : `Enable ${u.name}?`}>
                          <button className={`rounded-lg p-2 ${u.isActive ? "text-rose-600 hover:bg-rose-50" : "text-emerald-600 hover:bg-emerald-50"}`} title={u.isActive ? "Disable" : "Enable"}>
                            <Power className="h-4 w-4" />
                          </button>
                        </InlineAction>
                      )}
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      <Pagination base={`/o/${slug}/admin/settings`} params={q} total={pg.total} page={pg.page} size={pg.size} param="upage" noun="admin users" />
    </Card>
  );
}

async function CategoriesTab({ slug, orgId, canEdit, q }: { slug: string; orgId: number; canEdit: boolean; q: SP }) {
  const [memberCats, finCats, used] = await Promise.all([
    db.memberCategory.findMany({ where: { orgId }, orderBy: { name: "asc" }, include: { _count: { select: { members: true } } } }),
    db.financeCategory.findMany({ where: { orgId }, orderBy: { name: "asc" }, include: { _count: { select: { transactions: true } } } }),
    Promise.resolve(null),
  ]);
  void used;
  const groups = [
    { kind: "MEMBER", title: "Member Categories", hint: "Used for notice audiences and member filters", items: memberCats.map((c) => ({ id: c.id, name: c.name, count: c._count.members, locked: false })) },
    { kind: "INCOME", title: "Income Categories", hint: "Categories in use cannot be deleted", items: finCats.filter((c) => c.type === "INCOME").map((c) => ({ id: c.id, name: c.name, count: c._count.transactions, locked: c._count.transactions > 0 })) },
    { kind: "EXPENSE", title: "Expense Categories", hint: "Categories in use cannot be deleted", items: finCats.filter((c) => c.type === "EXPENSE").map((c) => ({ id: c.id, name: c.name, count: c._count.transactions, locked: c._count.transactions > 0 })) },
  ];
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {groups.map((g) => (
        <Card key={g.kind}>
          <CardHeader title={g.title} />
          <div className="space-y-3 p-4">
            <p className="text-xs text-muted">{g.hint}</p>
            {canEdit && (
              <ActionForm action={addCategory.bind(null, slug)} resetOnSuccess className="flex gap-2">
                <input type="hidden" name="kind" value={g.kind} />
                <Input name="name" placeholder="New category" required />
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
                  {canEdit && !c.locked && (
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
            return <Pagination base={`/o/${slug}/admin/settings`} params={q} total={pg.total} page={pg.page} size={pg.size} param={`p${g.kind}`} noun="categories" />;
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
