import Link from "next/link";
import { Ban, BellOff, BellRing, BookOpen, Lock, Pencil, Plus, Power, ShieldCheck, Smartphone, UserRoundX, Users, type LucideIcon } from "lucide-react";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { Modal } from "@/components/client-bits";
import { ActionForm, InlineAction, SubmitButton } from "@/components/form";
import { sp, Tabs, Pagination, paginate, type SP } from "@/components/list-tools";
import { ChangePasswordForm } from "@/components/password-form";
import { Avatar, Card, CardHeader, Field, Input, LinkButton, MiniStat, Notice, PageHeader, Pill, Select, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE, ONLY_DEACTIVATED } from "@/lib/deactivate";
import { isAutoIncomeCategory } from "@/lib/constants";
import { fyRange } from "@/lib/domain";
import { addMonths, cn, dateInput, todayUTC } from "@/lib/format";
import { normalizePermissions, permissionSummary } from "@/lib/permissions";
import { payModes } from "@/lib/pay-modes";
import { pushPublicKey, pushReach } from "@/lib/push";
import { fileUrl } from "@/lib/storage";
import { ensureDesignations } from "@/lib/designations";
import { changeOrgPassword } from "@/server/auth";
import type { ReactivateKind } from "@/server/reactivate";
import { addCategory, deleteCategory, deleteOrgUser, saveOpeningBalance, saveOrgProfile, setLedgerVisible, setPushEnabled, toggleOrgUser, updateCategory } from "@/server/settings";
import { MembershipFeeTab } from "./membership-fee-tab";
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
    { key: "fee", label: "Membership Fee", show: can("fees:view") },
    { key: "finance", label: "Opening Balance", show: can("settings:view") },
    { key: "app", label: "Member App", show: can("settings:view") },
    { key: "notifications", label: "Notifications", show: can("settings:view") },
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
              logo: fileUrl(org.logoFileId),
              banner: fileUrl(org.bannerFileId),
            }}
          />
        </Card>
      )}

      {tab === "users" && <UsersTab slug={slug} orgId={org.id} meId={user.id} isAdmin={isAdmin} perm={{ create: can("users:create"), edit: can("users:edit"), del: can("users:delete") }} q={q} />}
      {tab === "categories" && <CategoriesTab slug={slug} orgId={org.id} canAdd={can("masterdata:create")} canEdit={can("masterdata:edit")} canDelete={can("masterdata:delete")} q={q} />}
      {tab === "fee" && <MembershipFeeTab slug={slug} org={org} perm={{ create: can("fees:create"), edit: can("fees:edit") }} />}
      {tab === "finance" && <OpeningTab slug={slug} org={org} canEdit={can("settings:edit")} />}

      {tab === "app" && <MemberAppTab slug={slug} org={org} canEdit={can("settings:edit")} />}

      {tab === "notifications" && <NotificationsTab slug={slug} org={org} canEdit={can("settings:edit")} />}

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
  const off = showingDeactivated(q);
  const [users, offCount] = await Promise.all([
    db.orgUser.findMany({ where: { orgId, ...(off ? ONLY_DEACTIVATED : {}) }, orderBy: { id: "asc" } }),
    db.orgUser.count({ where: { orgId, ...ONLY_DEACTIVATED } }),
  ]);
  const pg = paginate(users, q, 10, "upage");
  const base = `/o/${slug}/admin/settings/users`;
  const settings = `/o/${slug}/admin/settings`;
  const keep = { tab: "users" };
  return (
    <Card>
      <CardHeader
        title="Admin Users"
        action={
          (perm.create || perm.del) && (
            <div className="flex flex-wrap items-center gap-2">
              {perm.del && <DeactivatedToggle base={settings} showing={off} count={offCount} keep={keep} />}
              {perm.create && !off && (
                <LinkButton href={`${base}/new`}>
                  <Plus className="h-4 w-4" /> Add Admin User
                </LinkButton>
              )}
            </div>
          )
        }
      />
      {off && <DeactivatedBanner what="admin users" base={settings} keep={keep} />}
      <div className="p-4">
        <p className="mb-4 text-xs text-muted">
          Each admin user has their own permissions (View, Create, Edit, Deactivate per feature). Menus, buttons and the server all follow them. <b>Full access</b> users are organization administrators.
        </p>
        {pg.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">{off ? "No deactivated admin users." : "No admin users."}</p>
        ) : (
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
                        <span>{permissionSummary(p)}</span>
                      )}
                    </Td>
                    <Td>{off ? <DeactivatedTag at={u.deactivatedAt} /> : u.isActive ? <Pill tone="green">Active</Pill> : <Pill tone="red">Sign-in disabled</Pill>}</Td>
                    <Td>
                      {off ? (
                        perm.del && (isAdmin || !full) && (
                          <div className="flex justify-end">
                            <ReactivateButton slug={slug} kind="user" id={u.id} />
                          </div>
                        )
                      ) : (
                        <div className="flex justify-end gap-1.5">
                          {perm.edit && (u.id === meId || isAdmin || !full) && (
                            <Link href={`${base}/${u.id}`} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="Edit">
                              <Pencil className="h-4 w-4" />
                            </Link>
                          )}
                          {perm.edit && touchable && (
                            <InlineAction action={toggleOrgUser.bind(null, slug)} hidden={{ id: u.id }} confirm={u.isActive ? `Disable sign-in for ${u.name}? They will not be able to sign in until you enable it again.` : `Enable sign-in for ${u.name}?`}>
                              <button className={`rounded-lg p-2 ${u.isActive ? "text-amber-600 hover:bg-amber-50" : "text-emerald-600 hover:bg-emerald-50"}`} title={u.isActive ? "Disable sign-in" : "Enable sign-in"}>
                                <Power className="h-4 w-4" />
                              </button>
                            </InlineAction>
                          )}
                          {perm.del && touchable && (
                            <InlineAction action={deleteOrgUser.bind(null, slug)} hidden={{ id: u.id }} confirm={`Deactivate admin user ${u.name}? They can no longer sign in. Their record is kept and you can reactivate them later.`}>
                              <button className="rounded-lg p-2 text-rose-600 hover:bg-rose-50" title="Deactivate">
                                <Ban className="h-4 w-4" />
                              </button>
                            </InlineAction>
                          )}
                        </div>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </div>
      <Pagination base={settings} params={q} total={pg.total} page={pg.page} size={pg.size} param="upage" noun="admin users" />
    </Card>
  );
}

const ACCOUNTS = [
  { id: "BANK", name: "Bank" },
  { id: "CASH", name: "Money in Hand" },
];
const nounOf = (g: { kind: string; noun?: string }) => (g.kind === "DESIGNATION" ? "designation" : (g.noun ?? "category"));
const short = (kind: string) => kind === "DESIGNATION" || kind === "PAYMODE";

async function CategoriesTab({ slug, orgId, canAdd, canEdit, canDelete, q }: { slug: string; orgId: number; canAdd: boolean; canEdit: boolean; canDelete: boolean; q: SP }) {
  const off = showingDeactivated(q);
  const which = off ? ONLY_DEACTIVATED : {};
  const [memberCats, finCats, designations, desigUse, subs, parents, modes, modeUse] = await Promise.all([
    db.memberCategory.findMany({ where: { orgId, ...which }, orderBy: { name: "asc" }, include: { _count: { select: { members: true } } } }),
    // relation counts are not filtered automatically: count active entries only
    db.financeCategory.findMany({ where: { orgId, ...which }, orderBy: { name: "asc" }, include: { _count: { select: { transactions: { where: ACTIVE } } } } }),
    off ? db.committeeDesignation.findMany({ where: { orgId, ...ONLY_DEACTIVATED }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }) : ensureDesignations(orgId),
    db.committeeMember.groupBy({ by: ["designation"], where: { committee: { orgId } }, _count: true }),
    db.financeSubCategory.findMany({ where: { orgId, ...which }, orderBy: [{ category: { name: "asc" } }, { name: "asc" }], include: { category: true, _count: { select: { transactions: { where: ACTIVE } } } } }),
    db.financeCategory.findMany({ where: { orgId }, orderBy: { name: "asc" }, select: { id: true, name: true, type: true } }),
    payModes(orgId),
    db.transaction.groupBy({ by: ["mode"], where: { orgId }, _count: true }),
  ]);
  const offCount = off
    ? 0 // not shown while the deactivated lists are open
    : (
        await Promise.all([
          db.memberCategory.count({ where: { orgId, ...ONLY_DEACTIVATED } }),
          db.financeCategory.count({ where: { orgId, ...ONLY_DEACTIVATED } }),
          db.financeSubCategory.count({ where: { orgId, ...ONLY_DEACTIVATED } }),
          db.committeeDesignation.count({ where: { orgId, ...ONLY_DEACTIVATED } }),
          db.paymentMode.count({ where: { orgId, ...ONLY_DEACTIVATED } }),
        ])
      ).reduce((a, b) => a + b, 0);
  const subGroup = (type: "INCOME" | "EXPENSE") => ({
    kind: `${type}_SUB`,
    title: type === "INCOME" ? "Income Sub Categories" : "Expense Sub Categories",
    hint: `Optional finer split of an ${type === "INCOME" ? "income" : "expense"} category`,
    react: "financeSubCategory" as const,
    noun: "sub category",
    choice: { name: "parentId", label: "Category", empty: "Select category", options: parents.filter((c) => c.type === type) },
    items: subs.filter((s) => s.category.type === type).map((s) => ({ id: s.id, name: s.name, under: s.category.name, chosen: s.categoryId, count: s._count.transactions, at: s.deactivatedAt })),
  });
  const groups: { kind: string; title: string; hint: string; react: ReactivateKind; noun?: string; choice?: { name: string; label: string; empty: string; options: { id: number | string; name: string }[] }; items: { id: number; name: string; under?: string; chosen?: number | string; count: number; at: Date | null }[] }[] = [
    { kind: "MEMBER", title: "Member Categories", hint: "Used for notice audiences and member filters", react: "memberCategory", items: memberCats.map((c) => ({ id: c.id, name: c.name, count: c._count.members, at: c.deactivatedAt })) },
    { kind: "INCOME", title: "Income Categories", hint: "A deactivated category stays on the entries that use it", react: "financeCategory", items: finCats.filter((c) => c.type === "INCOME").map((c) => ({ id: c.id, name: c.name, count: c._count.transactions, at: c.deactivatedAt })) },
    { kind: "EXPENSE", title: "Expense Categories", hint: "A deactivated category stays on the entries that use it", react: "financeCategory", items: finCats.filter((c) => c.type === "EXPENSE").map((c) => ({ id: c.id, name: c.name, count: c._count.transactions, at: c.deactivatedAt })) },
    { kind: "DESIGNATION", title: "Committee Designations", hint: "Choices for a member's role in a committee", react: "designation", items: designations.map((d) => ({ id: d.id, name: d.name, count: desigUse.find((u) => u.designation === d.name)?._count ?? 0, at: d.deactivatedAt })) },
    subGroup("INCOME"),
    subGroup("EXPENSE"),
    {
      kind: "PAYMODE",
      title: "Payment Modes",
      hint: "How money is paid or received, and where it is kept",
      react: "paymentMode",
      noun: "payment mode",
      choice: { name: "account", label: "Goes to", empty: "Goes to…", options: ACCOUNTS },
      items: modes.filter((m) => !!m.deactivatedAt === off).map((m) => ({ id: m.id, name: m.name, under: ACCOUNTS.find((a) => a.id === m.account)?.name, chosen: m.account, count: modeUse.find((u) => u.mode === m.code)?._count ?? 0, at: m.deactivatedAt })),
    },
  ];
  const settings = `/o/${slug}/admin/settings`;
  const keep = { tab: "categories" };
  return (
    <div className="space-y-4">
      {off ? (
        <Card className="pb-4">
          <DeactivatedBanner what="categories, designations and payment modes" base={settings} keep={keep} />
        </Card>
      ) : (
        canDelete && offCount > 0 && (
          <div className="flex justify-end">
            <DeactivatedToggle base={settings} showing={off} count={offCount} keep={keep} />
          </div>
        )
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => (
          <Card key={g.kind}>
            <CardHeader title={g.title} />
            <div className="space-y-3 p-4">
              <p className="text-xs text-muted">{g.hint}</p>
              {canAdd && !off && (
                <ActionForm action={addCategory.bind(null, slug)} resetOnSuccess keepOnError inlineErrors className="space-y-2">
                  <input type="hidden" name="kind" value={g.kind} />
                  {/* each box has its own wrapper, so an error sits right under it */}
                  {g.choice && (
                    <div>
                      <Select name={g.choice.name} required defaultValue="" aria-label={g.choice.label}>
                        <option value="">{g.choice.empty}</option>
                        {g.choice.options.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <Input name="name" aria-label={`${nounOf(g).charAt(0).toUpperCase()}${nounOf(g).slice(1)} name`} placeholder={`New ${nounOf(g)}`} required maxLength={short(g.kind) ? 60 : 80} />
                    </div>
                    <SubmitButton size="md" variant="soft">
                      <Plus className="h-4 w-4" />
                    </SubmitButton>
                  </div>
                </ActionForm>
              )}
              {off && g.items.length === 0 && <p className="text-sm text-muted">None deactivated.</p>}
              <ul className="divide-y divide-line">
                {paginate(g.items, q, 8, `p${g.kind}`).items.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className={off ? "text-muted" : undefined}>
                      {c.name} <span className="text-xs text-muted">({c.count})</span>
                      {c.under && <span className="block text-xs text-muted">{c.under}</span>}
                      {off && <span className="mt-0.5 block"><DeactivatedTag at={c.at} /></span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5">
                    {canEdit &&
                      !off &&
                      (g.kind === "INCOME" && isAutoIncomeCategory(c.name) ? (
                        <span className="p-1.5 text-slate-400" title="Used by automatic income entries: the name can’t be changed">
                          <Lock className="h-4 w-4" aria-label="Name can’t be changed" />
                        </span>
                      ) : (
                        <Modal
                          title={`Edit ${g.kind === "DESIGNATION" ? "Designation" : g.kind === "PAYMODE" ? "Payment Mode" : g.choice ? "Sub Category" : "Category"}`}
                          triggerTitle="Edit"
                          triggerClass="rounded-lg p-1.5 text-brand-600 hover:bg-brand-50"
                          trigger={<Pencil className="h-4 w-4" />}
                        >
                          <ActionForm action={updateCategory.bind(null, slug)} closeOnSuccess keepOnError inlineErrors className="space-y-4">
                            <input type="hidden" name="kind" value={g.kind} />
                            <input type="hidden" name="id" value={c.id} />
                            {g.choice && (
                              <Field label={g.choice.label} required>
                                <Select name={g.choice.name} required defaultValue={g.choice.options.some((p) => p.id === c.chosen) ? c.chosen : ""}>
                                  <option value="">{g.choice.empty}</option>
                                  {g.choice.options.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                                </Select>
                              </Field>
                            )}
                            <Field label="Name" required>
                              <Input name="name" defaultValue={c.name} required maxLength={short(g.kind) ? 60 : 80} />
                            </Field>
                            {c.count > 0 && <p className="text-xs text-muted">The new name also shows wherever this one is already used.</p>}
                            <div className="flex justify-end">
                              <SubmitButton>Save Changes</SubmitButton>
                            </div>
                          </ActionForm>
                        </Modal>
                      ))}
                    {canDelete &&
                      (off ? (
                        <ReactivateButton slug={slug} kind={g.react} id={c.id} compact />
                      ) : (
                        <InlineAction
                          action={deleteCategory.bind(null, slug)}
                          hidden={{ id: c.id, kind: g.kind }}
                          confirm={`Deactivate “${c.name}”? It is no longer offered for new records; ${/^(INCOME|EXPENSE|PAYMODE)/.test(g.kind) ? "entries" : "records"} that use it keep showing it. You can reactivate it later.`}>
                          <button className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50" title="Deactivate">
                            <Ban className="h-4 w-4" />
                          </button>
                        </InlineAction>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            {(() => {
              const pg = paginate(g.items, q, 8, `p${g.kind}`);
              return <Pagination base={`/o/${slug}/admin/settings`} params={q} total={pg.total} page={pg.page} size={pg.size} param={`p${g.kind}`} noun={g.kind === "DESIGNATION" ? "designations" : g.kind === "PAYMODE" ? "payment modes" : g.choice ? "sub categories" : "categories"} />;
            })()}
          </Card>
        ))}
      </div>
    </div>
  );
}

const PUSH_WHEN = [
  ["Notices", "a notice is published"],
  ["Events", "an event is created, or a payment is confirmed or rejected"],
  ["Meetings", "a member is invited, or a meeting is cancelled"],
  ["Polls", "a poll opens for voting"],
  ["Membership fees", "a fee is due or received"],
  ["Discussions", "a discussion is started for the member, or someone replies to theirs"],
] as const;

/** One on/off setting that is saved as soon as the switch is tapped. Without an action it is shown read-only. */
function SwitchRow({ on, icon: Icon, title, status, text, label, action, confirm }: { on: boolean; icon: LucideIcon; title: string; status: string; text: string; label: string; action: ((fd: FormData) => Promise<void>) | null; confirm?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-4 p-5">
      <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-lg", on ? "bg-linear-to-br from-violet-500 to-indigo-500 text-white shadow-violet-500/30" : "bg-slate-100 text-slate-500 shadow-none")}>
        <Icon className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="flex flex-wrap items-center gap-2 text-base font-bold text-ink">
          {title} <Pill tone={on ? "green" : "slate"}>{status}</Pill>
        </h2>
        <p className="mt-0.5 text-[13px] text-muted">{text}</p>
      </div>
      {action && (
        <InlineAction action={action} hidden={{ enabled: on ? 0 : 1 }} confirm={confirm}>
          <button type="submit" role="switch" aria-checked={on} aria-label={label} className={cn("relative h-8 w-14 shrink-0 rounded-full transition", on ? "bg-linear-to-r from-violet-500 to-brand-600" : "bg-slate-300 hover:bg-slate-400")}>
            <span className={cn("absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all", on ? "left-7" : "left-1")} />
          </button>
        </InlineAction>
      )}
    </div>
  );
}

function MemberAppTab({ slug, org, canEdit }: { slug: string; org: { ledgerVisibleToMembers: boolean }; canEdit: boolean }) {
  const on = org.ledgerVisibleToMembers;
  return (
    <div className="space-y-4">
      {!canEdit && <Notice tone="amber">You can view these settings but not change them.</Notice>}
      <Card className="overflow-hidden">
        <SwitchRow
          on={on}
          icon={BookOpen}
          title="Ledger"
          status={on ? "Shown to members" : "Hidden from members"}
          text={on ? "Members see the Ledger tile in the app, with the club's income, expenses and balances." : "Members do not see the Ledger tile and cannot open the ledger. Admins still see it under Finance."}
          label="Show the ledger in the member app"
          action={canEdit ? setLedgerVisible.bind(null, slug) : null}
          confirm={on ? undefined : "Show the ledger to all members? They will see the club's income, expenses and balances in the app."}
        />
      </Card>
    </div>
  );
}

async function NotificationsTab({ slug, org, canEdit }: { slug: string; org: { id: number; pushEnabled: boolean }; canEdit: boolean }) {
  const [reach, key] = await Promise.all([pushReach(org.id), pushPublicKey()]);
  const on = org.pushEnabled;
  return (
    <div className="space-y-4">
      {!key && <Notice tone="amber">Push notifications are not set up on this server yet, so nothing is sent.</Notice>}
      <Card className="overflow-hidden">
        <SwitchRow
          on={on}
          icon={on ? BellRing : BellOff}
          title="Push notifications"
          status={on ? "On for all members" : "Off"}
          text={on ? "Members get alerts on their phones, even when the app is closed." : "No alerts are sent to any member. Updates still show under the bell in the app."}
          label="Push notifications for all members"
          action={canEdit ? setPushEnabled.bind(null, slug) : null}
          confirm={on ? "Turn off push notifications for all members? Nobody gets alerts until you turn them on again. Their devices stay registered." : undefined}
        />
        <div className="border-t border-line bg-slate-50/60 px-5 py-4">
          <p className="text-xs font-bold text-ink">Members are alerted when</p>
          <ul className="mt-2 grid grid-cols-1 gap-x-8 gap-y-1.5 text-[13px] text-muted md:grid-cols-2 xl:grid-cols-3">
            {PUSH_WHEN.map(([what, when]) => (
              <li key={what}>
                <b className="text-ink">{what}:</b> {when}
              </li>
            ))}
          </ul>
        </div>
      </Card>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <MiniStat icon={Users} tone="sky" label="Active members" value={reach.members} />
        <MiniStat icon={Smartphone} tone="green" label="Have allowed alerts" value={reach.reached} sub={`${reach.devices} device${reach.devices === 1 ? "" : "s"}`} />
        <MiniStat icon={UserRoundX} tone="amber" label="Not allowed yet" value={reach.members - reach.reached} />
      </div>
      <Notice>
        Alerts are on for every member by default. Each phone also asks its owner for permission once, the first time they use the app&apos;s home screen, and members can turn alerts off for their own device under Profile.
      </Notice>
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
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
