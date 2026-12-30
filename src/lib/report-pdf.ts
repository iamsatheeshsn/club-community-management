import PDFDocument from "pdfkit";
import { fmtDate } from "@/lib/format";
import { PDF_COLORS as C, clean as cleanText, fitSize, initials, loadImage, printable } from "@/lib/members-pdf";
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
/** Line heights in a table cell, and the most lines one text may take (a row must fit on a page). */
const LINE = 10;
const SUB_LINE = 9;
const MAX_LINES = 24;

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
        const value = clean(t.value);
        const label = clean(`${t.label}${t.sub ? ` · ${t.sub}` : ""}`).toUpperCase();
        doc.fillColor(tone.fg).font("Helvetica-Bold").fontSize(fitSize(doc, value, w - 20, "Helvetica-Bold", 14, 8)).text(value, x + 12, y + 7, { width: w - 20, height: 18, ellipsis: true, lineBreak: false });
        doc.fillColor(C.muted).font("Helvetica").fontSize(fitSize(doc, label, w - 20, "Helvetica", 7.5, 5, 0.6)).text(label, x + 12, y + 28, { width: w - 20, characterSpacing: 0.6, height: 10, ellipsis: true, lineBreak: false });
      });
      y += 56;
    }
    return y;
  };

  /* ---------- tables ---------- */
  const cellOf = (c: Cell) => (typeof c === "object" ? c : { text: String(c) });
  const rowOf = (row: Row) => (Array.isArray(row) ? { cells: row, tone: undefined } : row);

  /** Text split into the lines that fit the width, at spaces; only a word wider than the column is split itself. */
  const linesOf = (text: string, w: number, font: string, size: number, characterSpacing = 0) => {
    doc.font(font).fontSize(size);
    const fits = (t: string) => doc.widthOfString(t, { characterSpacing }) <= w;
    const lines: string[] = [];
    let line = "";
    for (let word of text.split(" ")) {
      if (line && fits(`${line} ${word}`)) {
        line += ` ${word}`;
        continue;
      }
      if (line) lines.push(line);
      while (!fits(word) && word.length > 1) {
        let n = word.length - 1;
        while (n > 1 && !fits(word.slice(0, n))) n--;
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    lines.push(line);
    return lines.length > MAX_LINES ? [...lines.slice(0, MAX_LINES - 1), "…"] : lines;
  };

  const block = (lines: string[], x: number, y: number, w: number, lineH: number, font: string, size: number, color: string, align: "left" | "right" | "center", characterSpacing = 0) =>
    lines.forEach((t, i) => {
      // aligned by hand: the lines are already known to fit, so pdfkit must not wrap or shorten them again
      const tw = doc.font(font).fontSize(size).widthOfString(t, { characterSpacing });
      const dx = align === "right" ? w - tw : align === "center" ? (w - tw) / 2 : 0;
      doc.fillColor(color).text(t, x + dx, y + i * lineH, { lineBreak: false, characterSpacing });
    });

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

  /**
   * Column widths from what is in them. When everything fits on one line, spare room goes by the columns' own weights.
   * Otherwise numbers, dates and pills keep their width, and headings, sub texts and long left-aligned texts wrap at
   * spaces: each column gets at least its longest word, and the rest is shared by how much text it has.
   */
  const columnWidths = (s: Report["sections"][number]) => {
    const width = (text: string, font: string, size: number, characterSpacing = 0) => doc.font(font).fontSize(size).widthOfString(text, { characterSpacing });
    const longestWord = (text: string, font: string, size: number, characterSpacing = 0) => Math.max(...text.split(" ").map((t) => width(t, font, size, characterSpacing)));
    const rows = [...s.rows.map((row) => rowOf(row).cells), ...(s.total ? [s.total] : [])];
    const size = s.columns.map((col, i) => {
      const title = clean(col.title).toUpperCase();
      let want = width(title, "Helvetica-Bold", 7, 0.7);
      let min = longestWord(title, "Helvetica-Bold", 7, 0.7);
      for (const cells of rows) {
        if (cells[i] === undefined) continue;
        const c = cellOf(cells[i]);
        const text = clean(c.text);
        const main = c.pill ? width(text, "Helvetica-Bold", 7) + 19 : width(text, "Helvetica-Bold", 8.5);
        const wraps = !c.pill && (col.align ?? "left") === "left" && main > 58;
        want = Math.max(want, main);
        min = Math.max(min, wraps ? Math.min(longestWord(text, "Helvetica-Bold", 8.5), 110) : main);
        if (c.sub) {
          const sub = clean(c.sub);
          want = Math.max(want, width(sub, "Helvetica", 7.5));
          min = Math.max(min, Math.min(longestWord(sub, "Helvetica", 7.5), 110));
        }
      }
      return { want: want + 2, min: min + 2 };
    });
    // side padding of a cell: tighter when the table is too wide for one line per text
    const pad = size.reduce((a, c) => a + c.want + 16, 0) <= CONTENT_W ? 8 : 5;
    for (const c of size) {
      c.want += pad * 2;
      c.min += pad * 2;
    }
    const wants = size.reduce((a, c) => a + c.want, 0);
    const mins = size.reduce((a, c) => a + c.min, 0);
    const share = () => {
      if (wants <= CONTENT_W) {
        const weights = s.columns.reduce((a, c) => a + c.w, 0);
        return size.map((c, i) => c.want + ((CONTENT_W - wants) * s.columns[i].w) / weights);
      }
      if (mins >= CONTENT_W) return size.map((c) => (c.min / mins) * CONTENT_W);
      return size.map((c) => c.min + ((CONTENT_W - mins) * (c.want - c.min)) / (wants - mins));
    };
    return { widths: share(), pad };
  };

  let y = drawBand(true) + 16;
  y = drawIntro(y);
  const bottom = PAGE.h - PAGE.m - FOOTER_H;

  for (const s of r.sections) {
    const { widths, pad } = columnWidths(s);
    const colX = (i: number) => PAGE.m + widths.slice(0, i).reduce((a, w) => a + w, 0);
    const hasSub = s.rows.some((row) => rowOf(row).cells.some((c) => typeof c === "object" && !!c.sub));
    const ROW_H = hasSub ? 32 : 22;
    const titles = s.columns.map((c, i) => linesOf(clean(c.title).toUpperCase(), widths[i] - pad * 2, "Helvetica-Bold", 7, 0.7));
    const headH = HEAD_H + (Math.max(...titles.map((t) => t.length)) - 1) * SUB_LINE;

    const head = (yy: number) => {
      doc.roundedRect(PAGE.m, yy, CONTENT_W, headH, 6).fill("#EEF2FF");
      titles.forEach((t, i) => block(t, colX(i) + pad, yy + (headH - t.length * SUB_LINE) / 2 + 1.5, widths[i] - pad * 2, SUB_LINE, "Helvetica-Bold", 7, "#4338CA", s.columns[i].align ?? "left", 0.7));
      return yy + headH + 4;
    };
    const newPage = () => {
      doc.addPage();
      return drawBand(false) + 14;
    };
    /** A row's texts, wrapped to their columns, and the height they need (at least `base`). */
    const measure = (cells: Cell[], base: number, strong: boolean) => {
      const items = cells.slice(0, s.columns.length).map((raw, i) => {
        const c = cellOf(raw);
        const w = widths[i] - pad * 2;
        const font = c.bold || strong ? "Helvetica-Bold" : "Helvetica";
        const main = c.pill ? [clean(c.text)] : linesOf(clean(c.text), w, font, 8.5);
        const sub = c.sub ? linesOf(clean(c.sub), w, "Helvetica", c.pill ? 7 : 7.5) : [];
        const mainH = c.pill ? 15 : main.length * LINE + (sub.length ? 2 : 0);
        return { c, w, font, main, sub, mainH, h: mainH + sub.length * SUB_LINE };
      });
      return { items, h: Math.max(base, ...items.map((it) => it.h + 11)) };
    };
    const drawCells = ({ items, h }: ReturnType<typeof measure>, yy: number) =>
      items.forEach(({ c, w, font, main, sub, mainH, h: used }, i) => {
        const align = s.columns[i].align ?? "left";
        const x = colX(i) + pad;
        const top = yy + (h - used) / 2;
        if (c.pill) pill(main[0], x, w, top + (sub.length ? 0 : 1), c.pill, align);
        else block(main, x, top + 1, w, LINE, font, 8.5, c.tone ? TONE[c.tone].fg : sub.length ? C.navy : C.ink, align);
        if (sub.length) block(sub, x, top + mainH + 0.5, w, SUB_LINE, "Helvetica", c.pill ? 7 : 7.5, c.pill ? TONE.amber.fg : C.muted, align);
      });

    // the section title + header + at least one row must fit
    const need = (s.title ? 22 : 0) + headH + 4 + (s.rows.length ? measure(rowOf(s.rows[0]).cells, ROW_H, false).h : ROW_H);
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
      const { cells, tone } = rowOf(row);
      const m = measure(cells, ROW_H, false);
      if (y + m.h > bottom) y = head(newPage());
      if (tone) doc.roundedRect(PAGE.m, y, CONTENT_W, m.h, 6).fill(TONE[tone].bg);
      else if (i % 2 === 1) doc.roundedRect(PAGE.m, y, CONTENT_W, m.h, 6).fill(C.zebra);
      drawCells(m, y);
      y += m.h;
    });
    if (s.total && s.rows.length) {
      const m = measure(s.total, 24, true);
      if (y + m.h + 2 > bottom) y = head(newPage());
      y += 2;
      doc.roundedRect(PAGE.m, y, CONTENT_W, m.h, 6).fill("#E0E7FF");
      drawCells(m, y);
      y += m.h;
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
