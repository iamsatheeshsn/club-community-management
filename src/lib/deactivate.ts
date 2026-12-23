// Records are deactivated (deactivatedAt set) instead of deleted, so no data is lost.
// The database client hides deactivated rows from every top-level read; see `hideDeactivated`.
import { Prisma } from "@/generated/prisma/client";

/** Models with their own deactivatedAt column (Prisma client property names). */
const OWN = new Set([
  "subscriptionPayment",
  "orgUser",
  "memberCategory",
  "notice",
  "noticeAttachment",
  "financeCategory",
  "financeSubCategory",
  "transaction",
  "memberFee",
  "contribution",
  "committee",
  "committeeDesignation",
  "paymentMode",
  "meeting",
  "meetingAttachment",
  "event",
  "eventRegistration",
  "bankReconciliation",
  "poll",
  "forumThread",
  "forumReply",
]);

/** Child rows that disappear with their deactivated parent: model → relation field to that parent. */
const PARENT: Record<string, string> = {
  financeSubCategory: "category",
  noticeAttachment: "notice",
  meetingAttachment: "meeting",
  eventRegistration: "event",
  forumReply: "thread",
  forumImage: "thread",
  forumLike: "thread",
  committeeMember: "committee",
  meetingInvitee: "meeting",
  agendaItem: "meeting",
  pollOption: "poll",
  pollVote: "poll",
};

const READS = new Set(["findMany", "findFirst", "findFirstOrThrow", "findUnique", "findUniqueOrThrow", "count", "aggregate", "groupBy"]);

/** Spread into a `where` to include deactivated rows too (e.g. when numbering, or checking a name is free). */
export const INCLUDE_DEACTIVATED = { deactivatedAt: undefined };
/** `where` for deactivated rows only (the "Show deactivated" lists). */
export const ONLY_DEACTIVATED = { deactivatedAt: { not: null } } as const;
/** `where` / nested-include filter for active rows (top-level reads already get it automatically). */
export const ACTIVE = { deactivatedAt: null } as const;

function lower(model: string) {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

/**
 * Client extension: adds `deactivatedAt: null` (and the parent's, for child rows) to every top-level read.
 * A query whose `where` names `deactivatedAt` itself (INCLUDE_DEACTIVATED, ONLY_DEACTIVATED) is left alone.
 * Nested includes and relation counts are NOT covered: filter those with ACTIVE where it matters.
 */
export const hideDeactivated = Prisma.defineExtension({
  name: "hide-deactivated",
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (!READS.has(operation)) return query(args);
        const m = lower(model);
        const parent = PARENT[m];
        if (!OWN.has(m) && !parent) return query(args);
        const a = (args ?? {}) as { where?: Record<string, unknown> };
        const where = a.where ?? {};
        if ("deactivatedAt" in where) return query(args);
        const extra: Record<string, unknown>[] = [];
        if (OWN.has(m)) extra.push({ deactivatedAt: null });
        if (parent) extra.push({ [parent]: { deactivatedAt: null } });
        const and = where.AND === undefined ? [] : Array.isArray(where.AND) ? where.AND : [where.AND];
        return query({ ...a, where: { ...where, AND: [...and, ...extra] } } as typeof args);
      },
    },
  },
});
