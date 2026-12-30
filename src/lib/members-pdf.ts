import PDFDocument from "pdfkit";
import sharp from "sharp";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { readUpload } from "@/lib/storage";

/* Members directory as a printable A4 PDF: a branded header with counts, then one row per member with a round
 * photo (initials when there is none), contact, category, blood group, validity and a coloured status badge.
 * Uses PDF's built-in Helvetica, so text outside Latin-1 is dropped rather than printed as garbage. */

export type PdfMember = {
  name: string;
  membershipCode: string;
  mobile: string;
  whatsapp: string | null;
  email: string | null;
  occupation: string | null;
  locality: string | null;
  bloodGroup: string | null;
  status: "ACTIVE" | "PENDING" | "EXPIRED" | "INACTIVE";
  validTill: Date | null;
  photoFileId: number | null;
  category: { name: string } | null;
};

export const PDF_COLORS = {
  navy: "#0F1B3D",
  ink: "#1E293B",
  muted: "#64748B",
  line: "#E2E8F0",
  zebra: "#F8FAFC",
  brand: "#4F46E5",
  violet: "#7C3AED",
};
const C = PDF_COLORS;
const STATUS: Record<PdfMember["status"], { label: string; fg: string; bg: string }> = {
  ACTIVE: { label: "Active", fg: "#047857", bg: "#D1FAE5" },
  PENDING: { label: "Pending", fg: "#B45309", bg: "#FEF3C7" },
  EXPIRED: { label: "Expired", fg: "#BE123C", bg: "#FFE4E6" },
  INACTIVE: { label: "Inactive", fg: "#475569", bg: "#E2E8F0" },
};
export const AVATAR_TONES = ["#6366F1", "#0EA5E9", "#10B981", "#F59E0B", "#EC4899", "#8B5CF6", "#14B8A6", "#EF4444"];

export type Orientation = "portrait" | "landscape";
const A4 = { short: 595.28, long: 841.89 };

/** Page size and table columns. Landscape keeps every font, colour and row exactly as in portrait and gives the
 *  extra width to the columns whose text gets cut short (member, contact, category). */
function layout(orientation: Orientation) {
  const land = orientation === "landscape";
  const PAGE = { w: land ? A4.long : A4.short, h: land ? A4.short : A4.long, m: 32 };
  const CONTENT_W = PAGE.w - PAGE.m * 2;
  const w = land ? { member: 250, contact: 190, category: 136, blood: 40, valid: 66 } : { member: 170, contact: 118, category: 76, blood: 36, valid: 58 };
  const COLS = [
    { key: "no", title: "#", w: 24, align: "center" },
    { key: "member", title: "Member", w: w.member },
    { key: "contact", title: "Contact", w: w.contact },
    { key: "category", title: "Category", w: w.category },
    { key: "blood", title: "Blood", w: w.blood, align: "center" },
    { key: "valid", title: "Valid till", w: w.valid },
    { key: "status", title: "Status", w: CONTENT_W - (24 + w.member + w.contact + w.category + w.blood + w.valid), align: "center" },
  ] as const;
  return { PAGE, CONTENT_W, COLS };
}
const ROW_H = 42;
const HEAD_H = 22;
const FOOTER_H = 28;

/** Helvetica can only draw Latin-1 (plus a few typographic marks); anything else is left out. */
export const clean = (s: string | null | undefined) =>
  (s ?? "")
    .replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”•…]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** The size (from `size` down to `min`) at which a line fits the width, so long text is printed smaller before it is cut. */
export function fitSize(doc: PDFKit.PDFDocument, text: string, w: number, font: string, size: number, min = 6, characterSpacing = 0) {
  doc.font(font);
  for (let s = size; s > min; s -= 0.25) if (doc.fontSize(s).widthOfString(text, { characterSpacing }) <= w - 2) return s;
  return min;
}

/** Text worth printing: still has letters or digits once non-Latin-1 characters are dropped. */
export const printable = (s: string | null | undefined) => (/[A-Za-z0-9]/.test(clean(s)) ? clean(s) : "");

export const initials = (name: string) =>
  clean(name)
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

/** Square JPEG thumbnails (photos) or a PNG keeping transparency (logo); null when missing or unreadable. */
export async function loadImage(fileId: number | null | undefined, px: number, keepAlpha = false): Promise<Buffer | null> {
  if (!fileId) return null;
  const asset = await db.fileAsset.findUnique({ where: { id: fileId }, select: { storedPath: true, mime: true } });
  if (!asset || !asset.mime.startsWith("image/")) return null;
  const bytes = await readUpload(asset.storedPath);
  if (!bytes) return null;
  try {
    const img = sharp(bytes).rotate();
    return keepAlpha
      ? await img.resize(px, px, { fit: "inside", withoutEnlargement: true }).png().toBuffer()
      : await img.resize(px, px, { fit: "cover", position: "attention" }).flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer();
  } catch {
    return null;
  }
}

async function loadPhotos(members: PdfMember[]) {
  const out = new Map<number, Buffer>();
  const ids = [...new Set(members.map((m) => m.photoFileId).filter((id): id is number => !!id))];
  for (let i = 0; i < ids.length; i += 8) {
    await Promise.all(
      ids.slice(i, i + 8).map(async (id) => {
        const b = await loadImage(id, 96);
        if (b) out.set(id, b);
      }),
    );
  }
  return out;
}

export async function membersPdf(opts: {
  org: { name: string; tagline: string | null; logoFileId: number | null };
  members: PdfMember[];
  filters: string[];
  orientation?: Orientation;
}): Promise<Buffer> {
  const { org, members, filters } = opts;
  const { PAGE, CONTENT_W, COLS } = layout(opts.orientation ?? "portrait");
  const [logo, photos] = await Promise.all([loadImage(org.logoFileId, 160, true), loadPhotos(members)]);

  const doc = new PDFDocument({
    size: "A4",
    layout: opts.orientation ?? "portrait",
    margin: PAGE.m,
    bufferPages: true,
    info: { Title: `${clean(org.name)} – Member Directory`, Author: clean(org.name), Creator: "CommunityOS" },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));

  const today = fmtDate(new Date(), "long");
  const counts = { total: members.length, ACTIVE: 0, PENDING: 0, EXPIRED: 0, INACTIVE: 0 };
  for (const m of members) counts[m.status]++;

  /* ---------- header ---------- */
  const drawBand = (full: boolean) => {
    const h = full ? 104 : 54;
    const g = doc.linearGradient(0, 0, PAGE.w, h);
    g.stop(0, C.navy).stop(0.55, C.brand).stop(1, C.violet);
    doc.rect(0, 0, PAGE.w, h).fill(g);
    // soft decorative circles
    doc.save().fillOpacity(0.08).fillColor("#FFFFFF");
    doc.circle(PAGE.w - 40, 10, full ? 70 : 40).fill();
    doc.circle(PAGE.w - 120, h + 10, full ? 40 : 22).fill();
    doc.restore();

    const tile = full ? 60 : 34;
    const ty = (h - tile) / 2;
    doc.roundedRect(PAGE.m, ty, tile, tile, full ? 12 : 8).fill("#FFFFFF");
    if (logo) {
      const pad = full ? 6 : 4;
      doc.image(logo, PAGE.m + pad, ty + pad, { fit: [tile - pad * 2, tile - pad * 2], align: "center", valign: "center" });
    } else {
      doc.fillColor(C.brand).font("Helvetica-Bold").fontSize(full ? 22 : 13).text(initials(org.name), PAGE.m, ty + tile / 2 - (full ? 9 : 5), { width: tile, align: "center" });
    }

    const tx = PAGE.m + tile + 14;
    const tw = PAGE.w - tx - PAGE.m - 120;
    if (full) {
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(19).text(clean(org.name), tx, ty + 4, { width: tw, height: 24, ellipsis: true, lineBreak: false });
      doc.fillColor("#C7D2FE").font("Helvetica-Bold").fontSize(8.5).text("MEMBER DIRECTORY", tx, ty + 30, { characterSpacing: 1.6 });
      if (printable(org.tagline)) doc.fillColor("#E0E7FF").font("Helvetica").fontSize(8.5).text(printable(org.tagline), tx, ty + 44, { width: tw, height: 12, ellipsis: true, lineBreak: false });
      doc.fillColor("#E0E7FF").font("Helvetica").fontSize(8).text(`Generated ${today}`, PAGE.w - PAGE.m - 120, ty + 8, { width: 120, align: "right" });
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(22).text(String(counts.total), PAGE.w - PAGE.m - 120, ty + 22, { width: 120, align: "right" });
      doc.fillColor("#C7D2FE").font("Helvetica").fontSize(8).text(counts.total === 1 ? "member" : "members", PAGE.w - PAGE.m - 120, ty + 47, { width: 120, align: "right" });
    } else {
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(12).text(clean(org.name), tx, ty + 4, { width: tw, height: 15, ellipsis: true, lineBreak: false });
      doc.fillColor("#C7D2FE").font("Helvetica-Bold").fontSize(7).text("MEMBER DIRECTORY", tx, ty + 21, { characterSpacing: 1.4 });
    }
    return h;
  };

  /* ---------- summary tiles + filters (first page only) ---------- */
  const drawSummary = (y: number) => {
    const tiles: { label: string; n: number; fg: string; bg: string }[] = [
      { label: "Active", n: counts.ACTIVE, fg: STATUS.ACTIVE.fg, bg: "#ECFDF5" },
      { label: "Pending", n: counts.PENDING, fg: STATUS.PENDING.fg, bg: "#FFFBEB" },
      { label: "Expired", n: counts.EXPIRED, fg: STATUS.EXPIRED.fg, bg: "#FFF1F2" },
      { label: "Inactive", n: counts.INACTIVE, fg: STATUS.INACTIVE.fg, bg: "#F1F5F9" },
    ];
    const gap = 10;
    const w = (CONTENT_W - gap * (tiles.length - 1)) / tiles.length;
    tiles.forEach((t, i) => {
      const x = PAGE.m + i * (w + gap);
      doc.roundedRect(x, y, w, 40, 8).fill(t.bg);
      doc.roundedRect(x, y + 8, 3, 24, 1.5).fill(t.fg);
      doc.fillColor(t.fg).font("Helvetica-Bold").fontSize(16).text(String(t.n), x + 12, y + 7, { width: w - 20 });
      doc.fillColor(C.muted).font("Helvetica").fontSize(7.5).text(t.label.toUpperCase(), x + 12, y + 26, { width: w - 20, characterSpacing: 0.8 });
    });
    y += 50;
    if (filters.length) {
      doc.fillColor(C.muted).font("Helvetica").fontSize(8).text(`Filtered by: ${filters.map(clean).join("  ·  ")}`, PAGE.m, y, { width: CONTENT_W, height: 11, ellipsis: true, lineBreak: false });
      y += 16;
    }
    return y;
  };

  /* ---------- table ---------- */
  const colX = (i: number) => PAGE.m + COLS.slice(0, i).reduce((a, c) => a + c.w, 0);
  const drawTableHead = (y: number) => {
    doc.roundedRect(PAGE.m, y, CONTENT_W, HEAD_H, 6).fill("#EEF2FF");
    COLS.forEach((c, i) => {
      const align = "align" in c ? c.align : "left";
      const pad = align === "left" ? 8 : 0;
      doc.fillColor("#4338CA").font("Helvetica-Bold").fontSize(7).text(c.title.toUpperCase(), colX(i) + pad, y + 8, { width: c.w - pad, align, characterSpacing: 0.7, lineBreak: false });
    });
    return y + HEAD_H + 4;
  };

  const pill = (text: string, cx: number, y: number, fg: string, bg: string, size = 7) => {
    doc.font("Helvetica-Bold").fontSize(size);
    const w = doc.widthOfString(text) + 19;
    const x = cx - w / 2;
    doc.roundedRect(x, y, w, 13, 6.5).fill(bg);
    doc.circle(x + 7, y + 6.5, 1.8).fill(fg);
    doc.fillColor(fg).text(text, x + 12, y + 3.3, { width: w - 14, lineBreak: false });
  };

  const one = (text: string, x: number, y: number, w: number, font: string, size: number, color: string) =>
    doc.fillColor(color).font(font).fontSize(fitSize(doc, text, w, font, size)).text(text, x, y, { width: w, height: size + 3, ellipsis: true, lineBreak: false });

  const drawRow = (m: PdfMember, i: number, y: number) => {
    if (i % 2 === 1) doc.roundedRect(PAGE.m, y, CONTENT_W, ROW_H, 6).fill(C.zebra);
    const mid = y + ROW_H / 2;

    doc.fillColor(C.muted).font("Helvetica").fontSize(8).text(String(i + 1), colX(0), mid - 4, { width: COLS[0].w, align: "center", lineBreak: false });

    // photo (circle) or initials
    const r = 14;
    const px = colX(1) + 8;
    const photo = m.photoFileId ? photos.get(m.photoFileId) : undefined;
    if (photo) {
      doc.save();
      doc.circle(px + r, mid, r).clip();
      doc.image(photo, px, mid - r, { width: r * 2, height: r * 2 });
      doc.restore();
      doc.circle(px + r, mid, r).lineWidth(1).strokeColor("#FFFFFF").stroke();
    } else {
      const tone = AVATAR_TONES[[...m.name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % AVATAR_TONES.length]!;
      doc.circle(px + r, mid, r).fill(tone);
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(9).text(initials(m.name), px, mid - 4.5, { width: r * 2, align: "center", lineBreak: false });
    }
    const nx = px + r * 2 + 8;
    const nw = COLS[1].w - (nx - colX(1)) - 4;
    one(printable(m.name) || m.membershipCode, nx, mid - 11, nw, "Helvetica-Bold", 9.5, C.navy);
    one([m.membershipCode, printable(m.occupation)].filter(Boolean).join("  ·  "), nx, mid + 2, nw, "Helvetica", 7.5, C.muted);

    // contact: phone, then email / locality / a different WhatsApp number; a lone phone is centred in the row
    const cx = colX(2) + 8;
    const cw = COLS[2].w - 12;
    const sub = printable(m.email) || printable(m.locality) || (m.whatsapp && m.whatsapp !== m.mobile ? `WhatsApp ${clean(m.whatsapp)}` : "");
    one(clean(m.mobile), cx, sub ? mid - 11 : mid - 4.5, cw, "Helvetica-Bold", 8.5, C.ink);
    if (sub) one(sub, cx, mid + 2, cw, "Helvetica", 7.5, C.muted);

    // category: up to two lines, centred in the row
    const cat = printable(m.category?.name) || "—";
    const catW = COLS[3].w - 10;
    doc.font("Helvetica").fontSize(8);
    const catH = Math.min(doc.heightOfString(cat, { width: catW }), 20);
    doc.fillColor(C.ink).text(cat, colX(3) + 8, mid - catH / 2, { width: catW, height: 20, ellipsis: true });

    if (m.bloodGroup) {
      doc.font("Helvetica-Bold").fontSize(7.5);
      const bw = doc.widthOfString(clean(m.bloodGroup)) + 10;
      const bx = colX(4) + (COLS[4].w - bw) / 2;
      doc.roundedRect(bx, mid - 6.5, bw, 13, 3).fill("#FEE2E2");
      doc.fillColor("#B91C1C").text(clean(m.bloodGroup), bx, mid - 3.2, { width: bw, align: "center", lineBreak: false });
    } else {
      doc.fillColor(C.muted).font("Helvetica").fontSize(8).text("—", colX(4), mid - 4, { width: COLS[4].w, align: "center", lineBreak: false });
    }

    one(m.validTill ? fmtDate(m.validTill) : "—", colX(5) + 8, mid - 4, COLS[5].w - 8, "Helvetica", 8, C.ink);

    const st = STATUS[m.status];
    pill(st.label, colX(6) + COLS[6].w / 2, mid - 6.5, st.fg, st.bg);
  };

  /* ---------- pages ---------- */
  let y = drawBand(true) + 16;
  y = drawSummary(y);
  if (members.length === 0) {
    doc.fillColor(C.muted).font("Helvetica").fontSize(11).text("No members match these filters.", PAGE.m, y + 30, { width: CONTENT_W, align: "center" });
  } else {
    y = drawTableHead(y);
    members.forEach((m, i) => {
      if (y + ROW_H > PAGE.h - PAGE.m - FOOTER_H) {
        doc.addPage();
        y = drawTableHead(drawBand(false) + 14);
      }
      drawRow(m, i, y);
      y += ROW_H;
    });
  }

  /* ---------- footer on every page ---------- */
  const range = doc.bufferedPageRange();
  for (let p = range.start; p < range.start + range.count; p++) {
    doc.switchToPage(p);
    doc.page.margins.bottom = 0; // the footer sits inside the bottom margin; don't let pdfkit start a new page for it
    const fy = PAGE.h - PAGE.m - 6;
    doc.moveTo(PAGE.m, fy - 8).lineTo(PAGE.w - PAGE.m, fy - 8).lineWidth(0.6).strokeColor(C.line).stroke();
    doc.fillColor(C.muted).font("Helvetica").fontSize(7.5);
    doc.text(`${clean(org.name)} · Member Directory · ${today}`, PAGE.m, fy, { width: CONTENT_W / 2, lineBreak: false, height: 10, ellipsis: true });
    doc.text(`Page ${p - range.start + 1} of ${range.count}`, PAGE.m + CONTENT_W / 2, fy, { width: CONTENT_W / 2, align: "right", lineBreak: false });
  }

  doc.end();
  return done;
}
