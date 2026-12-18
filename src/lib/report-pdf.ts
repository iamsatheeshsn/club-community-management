import PDFDocument from "pdfkit";
import { fmtDate } from "@/lib/format";
import { PDF_COLORS as C, clean as cleanText, initials, loadImage, printable } from "@/lib/members-pdf";
import type { Cell, Report, Row, Tone } from "@/lib/reports";

/* Every report as an A4 PDF in the same style as the member directory: the gradient header with the
 * organization's logo, summary tiles, then each section as a zebra-striped table with a totals row and
 * page numbers. Built from the same Report the report page shows (src/lib/reports.ts). */

const TONE: Record<Tone, { fg: string; bg: string }> = {
  green: { fg: "#047857", bg: "#ECFDF5" },
  red: { fg: "#BE123C", bg: "#FFF1F2" },
  amber: { fg: "#B45309", bg: "#FFFBEB" },
  brand: { fg: "#4338CA", bg: "#EEF2FF" },
  violet: { fg: "#6D28D9", bg: "#F5F3FF" },
  sky: { fg: "#0369A1", bg: "#F0F9FF" },
  muted: { fg: C.muted, bg: "#F1F5F9" },
  ink: { fg: C.ink, bg: "#F8FAFC" },
};
const PILL_BG: Partial<Record<Tone, string>> = { green: "#D1FAE5", red: "#FFE4E6", amber: "#FEF3C7" };

/** Helvetica has no ₹: amounts are printed as "Rs. 1,200". */
const clean = (s: string | number | null | undefined) => cleanText(String(s ?? "").replace(/₹\s?/g, "Rs. ").replace(/−/g, "-"));

type Org = { name: string; tagline: string | null; logoFileId: number | null };
const HEAD_H = 22;
const FOOTER_H = 28;

export async function reportPdf(org: Org, r: Report): Promise<Buffer> {
  const land = r.orientation === "landscape";
  const PAGE = { w: land ? 841.89 : 595.28, h: land ? 595.28 : 841.89, m: 32 };
  const CONTENT_W = PAGE.w - PAGE.m * 2;
  const logo = await loadImage(org.logoFileId, 160, true);
  const title = clean(r.title);

  const doc = new PDFDocument({ size: "A4", layout: r.orientation, margin: PAGE.m, bufferPages: true, info: { Title: `${clean(org.name)} – ${title}`, Author: clean(org.name), Creator: "CommunityOS" } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));
  const today = fmtDate(new Date(), "long");

  /* ---------- header band ---------- */
  const drawBand = (full: boolean) => {
    const h = full ? 104 : 54;
    const g = doc.linearGradient(0, 0, PAGE.w, h);
    g.stop(0, C.navy).stop(0.55, C.brand).stop(1, C.violet);
    doc.rect(0, 0, PAGE.w, h).fill(g);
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
    const right = 150;
    const tw = PAGE.w - tx - PAGE.m - right;
    if (full) {
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(19).text(clean(org.name), tx, ty + 4, { width: tw, height: 24, ellipsis: true, lineBreak: false });
      doc.fillColor("#C7D2FE").font("Helvetica-Bold").fontSize(8.5).text(title.toUpperCase(), tx, ty + 30, { characterSpacing: 1.6, width: tw, height: 12, ellipsis: true, lineBreak: false });
      if (printable(org.tagline)) doc.fillColor("#E0E7FF").font("Helvetica").fontSize(8.5).text(printable(org.tagline), tx, ty + 44, { width: tw, height: 12, ellipsis: true, lineBreak: false });
      doc.fillColor("#E0E7FF").font("Helvetica").fontSize(8).text(`Generated ${today}`, PAGE.w - PAGE.m - right, ty + 8, { width: right, align: "right" });
      if (r.headline) {
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(20).text(clean(r.headline.value), PAGE.w - PAGE.m - right, ty + 22, { width: right, align: "right", height: 24, ellipsis: true, lineBreak: false });
        doc.fillColor("#C7D2FE").font("Helvetica").fontSize(8).text(clean(r.headline.label), PAGE.w - PAGE.m - right, ty + 47, { width: right, align: "right" });
      }
    } else {
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(12).text(clean(org.name), tx, ty + 4, { width: tw, height: 15, ellipsis: true, lineBreak: false });
      doc.fillColor("#C7D2FE").font("Helvetica-Bold").fontSize(7).text(title.toUpperCase(), tx, ty + 21, { characterSpacing: 1.4, width: tw, height: 10, ellipsis: true, lineBreak: false });
    }
    return h;
  };

  /* ---------- scope, filters, tiles (first page) ---------- */
  const drawIntro = (y: number) => {
    doc.fillColor(C.navy).font("Helvetica-Bold").fontSize(11).text(clean(r.scope), PAGE.m, y, { width: CONTENT_W, height: 14, ellipsis: true, lineBreak: false });
    y += 16;
    if (r.filters.length) {
      doc.fillColor(C.muted).font("Helvetica").fontSize(8).text(`Filtered by: ${r.filters.map(clean).join("  ·  ")}`, PAGE.m, y, { width: CONTENT_W, height: 11, ellipsis: true, lineBreak: false });
      y += 14;
    }
    y += 4;
    if (r.tiles.length) {
      const gap = 10;
      const w = (CONTENT_W - gap * (r.tiles.length - 1)) / r.tiles.length;
      r.tiles.forEach((t, i) => {
        const x = PAGE.m + i * (w + gap);
        const tone = TONE[t.tone];
        doc.roundedRect(x, y, w, 44, 8).fill(tone.bg);
        doc.roundedRect(x, y + 9, 3, 26, 1.5).fill(tone.fg);
        doc.fillColor(tone.fg).font("Helvetica-Bold").fontSize(14).text(clean(t.value), x + 12, y + 7, { width: w - 20, height: 18, ellipsis: true, lineBreak: false });
        doc.fillColor(C.muted).font("Helvetica").fontSize(7.5).text(clean(`${t.label}${t.sub ? ` · ${t.sub}` : ""}`).toUpperCase(), x + 12, y + 28, { width: w - 20, characterSpacing: 0.6, height: 10, ellipsis: true, lineBreak: false });
      });
      y += 56;
    }
    return y;
  };

  /* ---------- tables ---------- */
  const cellOf = (c: Cell) => (typeof c === "object" ? c : { text: String(c) });
  const rowOf = (row: Row) => (Array.isArray(row) ? { cells: row, tone: undefined } : row);

  const one = (text: string, x: number, y: number, w: number, font: string, size: number, color: string, align: "left" | "right" | "center") =>
    doc.fillColor(color).font(font).fontSize(size).text(text, x, y, { width: w, height: size + 3, ellipsis: true, lineBreak: false, align });

  const pill = (text: string, x: number, w: number, y: number, tone: Tone, align: "left" | "right" | "center") => {
    const fg = TONE[tone].fg;
    const bg = PILL_BG[tone] ?? TONE[tone].bg;
    doc.font("Helvetica-Bold").fontSize(7);
    const pw = doc.widthOfString(text) + 19;
    const px = align === "center" ? x + (w - pw) / 2 : align === "right" ? x + w - pw : x;
    doc.roundedRect(px, y, pw, 13, 6.5).fill(bg);
    doc.circle(px + 7, y + 6.5, 1.8).fill(fg);
    doc.fillColor(fg).text(text, px + 12, y + 3.3, { width: pw - 14, lineBreak: false });
  };

  let y = drawBand(true) + 16;
  y = drawIntro(y);
  const bottom = PAGE.h - PAGE.m - FOOTER_H;

  for (const s of r.sections) {
    const total = s.columns.reduce((a, c) => a + c.w, 0);
    const widths = s.columns.map((c) => (c.w / total) * CONTENT_W);
    const colX = (i: number) => PAGE.m + widths.slice(0, i).reduce((a, w) => a + w, 0);
    const hasSub = s.rows.some((row) => rowOf(row).cells.some((c) => typeof c === "object" && !!c.sub));
    const ROW_H = hasSub ? 32 : 22;

    const head = (yy: number) => {
      doc.roundedRect(PAGE.m, yy, CONTENT_W, HEAD_H, 6).fill("#EEF2FF");
      s.columns.forEach((c, i) => {
        const align = c.align ?? "left";
        doc.fillColor("#4338CA").font("Helvetica-Bold").fontSize(7).text(clean(c.title).toUpperCase(), colX(i) + 8, yy + 8, { width: widths[i] - 16, align, characterSpacing: 0.7, lineBreak: false, height: 9, ellipsis: true });
      });
      return yy + HEAD_H + 4;
    };
    const newPage = () => {
      doc.addPage();
      return drawBand(false) + 14;
    };
    const drawCells = (cells: Cell[], yy: number, h: number, strong: boolean) => {
      const mid = yy + h / 2;
      cells.forEach((raw, i) => {
        if (i >= s.columns.length) return;
        const c = cellOf(raw);
        const align = s.columns[i].align ?? "left";
        const x = colX(i) + 8;
        const w = widths[i] - 16;
        const text = clean(c.text);
        const sub = c.sub ? clean(c.sub) : "";
        if (c.pill) {
          pill(text, x, w, sub ? mid - 11 : mid - 6.5, c.pill, align);
          if (sub) one(sub, x, mid + 4, w, "Helvetica", 7, TONE.amber.fg, align);
          return;
        }
        const color = c.tone ? TONE[c.tone].fg : C.ink;
        const font = c.bold || strong ? "Helvetica-Bold" : "Helvetica";
        if (sub) {
          one(text, x, mid - 11, w, font, 8.5, c.tone ? color : C.navy, align);
          one(sub, x, mid + 2, w, "Helvetica", 7.5, C.muted, align);
        } else {
          one(text, x, mid - 4.5, w, font, 8.5, color, align);
        }
      });
    };

    // the section title + header + at least one row must fit
    const need = (s.title ? 22 : 0) + HEAD_H + 4 + ROW_H;
    if (y + need > bottom) y = newPage();
    if (s.title) {
      doc.fillColor(C.navy).font("Helvetica-Bold").fontSize(10.5).text(clean(s.title), PAGE.m, y, { width: CONTENT_W, height: 14, ellipsis: true, lineBreak: false });
      y += 20;
    }
    y = head(y);
    if (s.rows.length === 0) {
      doc.fillColor(C.muted).font("Helvetica").fontSize(9.5).text(clean(s.empty), PAGE.m, y + 10, { width: CONTENT_W, align: "center" });
      y += 36;
    }
    s.rows.forEach((row, i) => {
      if (y + ROW_H > bottom) y = head(newPage());
      const { cells, tone } = rowOf(row);
      if (tone) doc.roundedRect(PAGE.m, y, CONTENT_W, ROW_H, 6).fill(TONE[tone].bg);
      else if (i % 2 === 1) doc.roundedRect(PAGE.m, y, CONTENT_W, ROW_H, 6).fill(C.zebra);
      drawCells(cells, y, ROW_H, false);
      y += ROW_H;
    });
    if (s.total && s.rows.length) {
      const h = s.total.some((c) => typeof c === "object" && !!c.sub) ? 32 : 24;
      if (y + h + 2 > bottom) y = head(newPage());
      y += 2;
      doc.roundedRect(PAGE.m, y, CONTENT_W, h, 6).fill("#E0E7FF");
      drawCells(s.total, y, h, true);
      y += h;
    }
    y += 18;
  }

  /* ---------- footer on every page ---------- */
  const range = doc.bufferedPageRange();
  for (let p = range.start; p < range.start + range.count; p++) {
    doc.switchToPage(p);
    doc.page.margins.bottom = 0;
    const fy = PAGE.h - PAGE.m - 6;
    doc.moveTo(PAGE.m, fy - 8).lineTo(PAGE.w - PAGE.m, fy - 8).lineWidth(0.6).strokeColor(C.line).stroke();
    doc.fillColor(C.muted).font("Helvetica").fontSize(7.5);
    doc.text(`${clean(org.name)} · ${title} · ${today}`, PAGE.m, fy, { width: CONTENT_W * 0.7, lineBreak: false, height: 10, ellipsis: true });
    doc.text(`Page ${p - range.start + 1} of ${range.count}`, PAGE.m + CONTENT_W * 0.7, fy, { width: CONTENT_W * 0.3, align: "right", lineBreak: false });
  }

  doc.end();
  return done;
}
