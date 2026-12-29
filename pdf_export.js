(function (global) {
  "use strict";

  // Zero-dependency client-side A4 PDF Generator using native Canvas Thai shaping + PDF 1.4 JPEG pages.
  // Downloads real .pdf files directly without opening window.print().

  const PAGE_W = 1240; // A4 @ 150 DPI
  const PAGE_H = 1754;
  const MARGIN_X = 68;
  const MARGIN_TOP = 64;
  const MARGIN_BOTTOM = 76;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const FONT_FAMILY = '"IBM Plex Sans Thai", "Tahoma", "Segoe UI", sans-serif';

  function wrapLines(ctx, text, maxWidth) {
    const rawParagraphs = String(text ?? "").split(/\r?\n/);
    const lines = [];

    rawParagraphs.forEach((para) => {
      if (!para) {
        lines.push("");
        return;
      }
      // Support both space-separated and continuous Thai strings cleanly
      let current = "";
      const chars = Array.from(para);
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        const test = current + ch;
        if (ctx.measureText(test).width > maxWidth && current.length > 0) {
          // Try breaking at last space if reasonable
          const lastSpace = current.lastIndexOf(" ");
          if (lastSpace > current.length * 0.45) {
            lines.push(current.slice(0, lastSpace));
            current = current.slice(lastSpace + 1) + ch;
          } else {
            lines.push(current);
            current = ch === " " ? "" : ch;
          }
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);
    });

    return lines.length ? lines : [""];
  }

  function dataUrlToUint8(dataUrl) {
    const b64 = String(dataUrl).split(",")[1] || "";
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function buildPdfBlobFromCanvases(canvases) {
    const encoder = new TextEncoder();
    const chunks = [];
    let byteOffset = 0;
    const offsets = [0]; // index 0 unused

    function pushBytes(u8) {
      chunks.push(u8);
      byteOffset += u8.length;
    }

    function pushAscii(str) {
      pushBytes(encoder.encode(str));
    }

    pushAscii("%PDF-1.4\n");
    pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    // Pre-assign IDs:
    // 1 = Catalog, 2 = Pages
    // For each page i: imgId = 3 + i*3, contentId = 4 + i*3, pageId = 5 + i*3
    const pageIds = [];
    for (let i = 0; i < canvases.length; i++) {
      pageIds.push(5 + i * 3);
    }

    // Object 1: Catalog
    offsets[1] = byteOffset;
    pushAscii("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    // Object 2: Pages
    offsets[2] = byteOffset;
    pushAscii(`2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>\nendobj\n`);

    for (let i = 0; i < canvases.length; i++) {
      const canvas = canvases[i];
      const imgId = 3 + i * 3;
      const contentId = 4 + i * 3;
      const pageId = 5 + i * 3;

      const jpegUrl = canvas.toDataURL("image/jpeg", 0.92);
      const jpegBytes = dataUrlToUint8(jpegUrl);

      // Image XObject
      offsets[imgId] = byteOffset;
      pushAscii(
        `${imgId} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
      );
      pushBytes(jpegBytes);
      pushAscii("\nendstream\nendobj\n");

      // Page Content Stream (A4 points: 595.28 x 841.89)
      const contentStr = `q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n`;
      const contentBytes = encoder.encode(contentStr);
      offsets[contentId] = byteOffset;
      pushAscii(`${contentId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
      pushBytes(contentBytes);
      pushAscii("endstream\nendobj\n");

      // Page Object
      offsets[pageId] = byteOffset;
      pushAscii(
        `${pageId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] ` +
        `/Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\n` +
        `endobj\n`
      );
    }

    const totalObjs = 2 + canvases.length * 3;
    const xrefOffset = byteOffset;
    pushAscii(`xref\n0 ${totalObjs + 1}\n`);
    pushAscii("0000000000 65535 f \n");
    for (let id = 1; id <= totalObjs; id++) {
      const offStr = String(offsets[id]).padStart(10, "0");
      pushAscii(`${offStr} 00000 n \n`);
    }
    pushAscii(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

    return new Blob(chunks, { type: "application/pdf" });
  }

  class PdfDocumentBuilder {
    constructor() {
      this.pages = [];
      this.ctx = null;
      this.y = MARGIN_TOP;
      this.newPage();
    }

    newPage() {
      const canvas = document.createElement("canvas");
      canvas.width = PAGE_W;
      canvas.height = PAGE_H;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, PAGE_W, PAGE_H);
      this.pages.push(canvas);
      this.ctx = ctx;
      this.y = MARGIN_TOP;
    }

    ensureSpace(neededPx) {
      if (this.y + neededPx > PAGE_H - MARGIN_BOTTOM) {
        this.newPage();
        return true;
      }
      return false;
    }

    drawHeader(officeName, orgSub, title, meta) {
      const ctx = this.ctx;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";

      ctx.fillStyle = "#101828";
      ctx.font = `700 28px ${FONT_FAMILY}`;
      ctx.fillText(officeName || "ระบบบัญชีทุนการศึกษา", PAGE_W / 2, this.y, CONTENT_W);
      this.y += 38;

      if (orgSub) {
        ctx.fillStyle = "#475569";
        ctx.font = `400 18px ${FONT_FAMILY}`;
        ctx.fillText(orgSub, PAGE_W / 2, this.y, CONTENT_W);
        this.y += 28;
      }

      ctx.fillStyle = "#101828";
      ctx.font = `700 24px ${FONT_FAMILY}`;
      ctx.fillText(title, PAGE_W / 2, this.y, CONTENT_W);
      this.y += 34;

      if (meta) {
        ctx.fillStyle = "#475569";
        ctx.font = `400 17px ${FONT_FAMILY}`;
        ctx.fillText(meta, PAGE_W / 2, this.y, CONTENT_W);
        this.y += 28;
      }

      ctx.strokeStyle = "#101828";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, this.y + 4);
      ctx.lineTo(PAGE_W - MARGIN_X, this.y + 4);
      ctx.stroke();
      this.y += 24;
    }

    drawSummaryCards(cards) {
      if (!cards || !cards.length) return;
      this.ensureSpace(98);
      const ctx = this.ctx;
      const gap = 16;
      const cardW = (CONTENT_W - gap * (cards.length - 1)) / cards.length;
      const cardH = 82;

      cards.forEach((c, idx) => {
        const x = MARGIN_X + idx * (cardW + gap);
        ctx.fillStyle = "#f9fafb";
        ctx.strokeStyle = "#d0d5dd";
        ctx.lineWidth = 1.5;
        ctx.fillRect(x, this.y, cardW, cardH);
        ctx.strokeRect(x, this.y, cardW, cardH);

        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = "#475569";
        ctx.font = `600 16px ${FONT_FAMILY}`;
        ctx.fillText(c.label, x + 14, this.y + 12);

        ctx.fillStyle = c.color || "#101828";
        ctx.font = `700 24px ${FONT_FAMILY}`;
        ctx.fillText(c.value, x + 14, this.y + 40);
      });

      this.y += cardH + 22;
    }

    drawSectionTitle(title) {
      this.ensureSpace(54);
      const ctx = this.ctx;
      ctx.fillStyle = "#f2f4f7";
      ctx.fillRect(MARGIN_X, this.y, CONTENT_W, 38);
      ctx.fillStyle = "#101828";
      ctx.fillRect(MARGIN_X, this.y, 6, 38);

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = `700 19px ${FONT_FAMILY}`;
      ctx.fillText(title, MARGIN_X + 16, this.y + 19, CONTENT_W - 28);
      this.y += 48;
    }

    drawKeyValuePairs(pairs) {
      const ctx = this.ctx;
      const labelW = 240;
      const valW = CONTENT_W - labelW - 32;
      const lineH = 26;

      pairs.forEach(([k, v, valColor]) => {
        ctx.font = `600 18px ${FONT_FAMILY}`;
        const lines = wrapLines(ctx, v || "-", valW);
        const rowH = Math.max(36, lines.length * lineH + 12);
        this.ensureSpace(rowH);

        ctx.fillStyle = "#f9fafb";
        ctx.fillRect(MARGIN_X, this.y, labelW, rowH);
        ctx.strokeStyle = "#d0d5dd";
        ctx.lineWidth = 1;
        ctx.strokeRect(MARGIN_X, this.y, labelW, rowH);
        ctx.strokeRect(MARGIN_X + labelW, this.y, CONTENT_W - labelW, rowH);

        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = "#475569";
        ctx.font = `600 17px ${FONT_FAMILY}`;
        ctx.fillText(k, MARGIN_X + 12, this.y + 10);

        ctx.fillStyle = valColor || "#101828";
        ctx.font = `600 18px ${FONT_FAMILY}`;
        lines.forEach((line, idx) => {
          ctx.fillText(line, MARGIN_X + labelW + 14, this.y + 10 + idx * lineH);
        });
        this.y += rowH;
      });
      this.y += 18;
    }

    drawTable(columns, rows) {
      const ctx = this.ctx;
      const totalWeight = columns.reduce((s, c) => s + (c.width || 1), 0);
      const colWidths = columns.map((c) => ((c.width || 1) / totalWeight) * CONTENT_W);
      const headerH = 40;
      const lineH = 22;

      const drawHeaderRow = () => {
        this.ensureSpace(headerH + 34);
        let x = MARGIN_X;
        columns.forEach((col, i) => {
          const w = colWidths[i];
          ctx.fillStyle = "#f2f4f7";
          ctx.strokeStyle = "#d0d5dd";
          ctx.lineWidth = 1.2;
          ctx.fillRect(x, this.y, w, headerH);
          ctx.strokeRect(x, this.y, w, headerH);

          ctx.fillStyle = "#101828";
          ctx.font = `700 16px ${FONT_FAMILY}`;
          ctx.textAlign = col.align || "left";
          ctx.textBaseline = "middle";
          const tx = col.align === "right" ? x + w - 10 : col.align === "center" ? x + w / 2 : x + 10;
          ctx.fillText(col.label, tx, this.y + headerH / 2);
          x += w;
        });
        this.y += headerH;
      };

      drawHeaderRow();

      if (!rows || rows.length === 0) {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#d0d5dd";
        ctx.fillRect(MARGIN_X, this.y, CONTENT_W, 40);
        ctx.strokeRect(MARGIN_X, this.y, CONTENT_W, 40);
        ctx.fillStyle = "#667085";
        ctx.font = `400 16px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("ไม่มีรายการ", MARGIN_X + CONTENT_W / 2, this.y + 20);
        this.y += 54;
        return;
      }

      rows.forEach((row, rIdx) => {
        ctx.font = `400 16px ${FONT_FAMILY}`;
        const cellLines = columns.map((col, i) => {
          const cellVal = typeof row[i] === "object" && row[i] !== null ? row[i].text : row[i];
          return wrapLines(ctx, cellVal ?? "-", colWidths[i] - 20);
        });
        const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
        const rowH = Math.max(36, maxLines * lineH + 14);

        if (this.ensureSpace(rowH)) {
          drawHeaderRow();
        }

        let x = MARGIN_X;
        const bg = rIdx % 2 === 1 ? "#fcfcfd" : "#ffffff";
        columns.forEach((col, i) => {
          const w = colWidths[i];
          const rawCell = row[i];
          const cellColor = typeof rawCell === "object" && rawCell !== null && rawCell.color ? rawCell.color : "#101828";
          const cellBold = typeof rawCell === "object" && rawCell !== null && rawCell.bold;

          ctx.fillStyle = bg;
          ctx.strokeStyle = "#d0d5dd";
          ctx.lineWidth = 1;
          ctx.fillRect(x, this.y, w, rowH);
          ctx.strokeRect(x, this.y, w, rowH);

          ctx.fillStyle = cellColor;
          ctx.font = `${cellBold ? "700" : "400"} 16px ${FONT_FAMILY}`;
          ctx.textAlign = col.align || "left";
          ctx.textBaseline = "top";
          const tx = col.align === "right" ? x + w - 10 : col.align === "center" ? x + w / 2 : x + 10;

          cellLines[i].forEach((line, lIdx) => {
            ctx.fillText(line, tx, this.y + 8 + lIdx * lineH);
          });
          x += w;
        });

        this.y += rowH;
      });

      this.y += 18;
    }

    drawCenteredCanvas(sourceCanvas, paddingBottom = 20) {
      if (!sourceCanvas || !sourceCanvas.width) return;
      const scale = Math.min(1.6, (CONTENT_W * 0.7) / sourceCanvas.width);
      const dw = Math.round(sourceCanvas.width * scale);
      const dh = Math.round(sourceCanvas.height * scale);
      this.ensureSpace(dh + 36);

      const x = Math.round((PAGE_W - dw) / 2);
      this.ctx.strokeStyle = "#d0d5dd";
      this.ctx.lineWidth = 1.5;
      this.ctx.strokeRect(x - 16, this.y, dw + 32, dh + 24);
      this.ctx.drawImage(sourceCanvas, x, this.y + 12, dw, dh);
      this.y += dh + 24 + paddingBottom;
    }

    drawBannerTotal(label, value, color) {
      this.ensureSpace(56);
      const ctx = this.ctx;
      ctx.fillStyle = "#f2f4f7";
      ctx.strokeStyle = "#101828";
      ctx.lineWidth = 2;
      ctx.fillRect(MARGIN_X, this.y, CONTENT_W, 46);
      ctx.strokeRect(MARGIN_X, this.y, CONTENT_W, 46);

      ctx.textBaseline = "middle";
      ctx.fillStyle = "#101828";
      ctx.font = `700 18px ${FONT_FAMILY}`;
      ctx.textAlign = "left";
      ctx.fillText(label, MARGIN_X + 16, this.y + 23);

      ctx.fillStyle = color || "#101828";
      ctx.textAlign = "right";
      ctx.fillText(value, MARGIN_X + CONTENT_W - 16, this.y + 23);
      this.y += 64;
    }

    drawSignatures() {
      this.ensureSpace(150);
      this.y += 18;
      const ctx = this.ctx;
      const leftCx = MARGIN_X + CONTENT_W * 0.25;
      const rightCx = MARGIN_X + CONTENT_W * 0.75;

      const drawSig = (cx, role) => {
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(cx - 140, this.y + 42);
        ctx.lineTo(cx + 140, this.y + 42);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = "#101828";
        ctx.font = `400 16px ${FONT_FAMILY}`;
        ctx.fillText("(....................................................)", cx, this.y + 52);
        ctx.fillText(role, cx, this.y + 78);
        ctx.fillText("วันที่ ......../......../........", cx, this.y + 104);
      };

      drawSig(leftCx, "ผู้จัดทำรายงาน / เจ้าหน้าที่สำนักงานทุน");
      drawSig(rightCx, "ผู้ตรวจสอบ / หัวหน้างาน");
      this.y += 136;
    }

    finalizeFooters() {
      const total = this.pages.length;
      this.pages.forEach((canvas, idx) => {
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#667085";
        ctx.font = `400 14px ${FONT_FAMILY}`;
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(`หน้า ${idx + 1} / ${total}`, PAGE_W - MARGIN_X, PAGE_H - 26);
      });
    }

    download(filename) {
      this.finalizeFooters();
      const blob = buildPdfBlobFromCanvases(this.pages);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
  }

  global.DirectPdf = {
    PdfDocumentBuilder
  };
})(window);
