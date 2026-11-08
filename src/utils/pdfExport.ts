import { jsPDF } from 'jspdf';

export interface PdfSummaryCard {
  label: string;
  value: string;
  subtext?: string;
  accentColor?: string;
}

export interface PdfTableSection {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: string[][];
  colAlignments?: Array<'left' | 'center' | 'right'>;
  colWidths?: number[]; // relative weights, e.g. [2, 1, 1, 1]
}

export interface PayoutPdfReportOptions {
  filename: string;
  reportTitle: string;
  reportSubtitle: string;
  periodLabel: string;
  generatedBy?: string;
  summaryCards?: PdfSummaryCard[];
  sections: PdfTableSection[];
  footerNote?: string;
}

/**
 * Generates and downloads a multi-page A4 PDF report using high-DPI Canvas rendering
 * embedded into jsPDF so both Bengali (বাংলা) and English glyphs render with 100% fidelity.
 */
export function exportPayoutReportToPdf(options: PayoutPdfReportOptions): void {
  const PAGE_WIDTH_PX = 1240; // A4 width at ~150 DPI
  const PAGE_HEIGHT_PX = 1754; // A4 height at ~150 DPI
  const MARGIN_X = 56;
  const CONTENT_WIDTH = PAGE_WIDTH_PX - MARGIN_X * 2;
  const TOP_MARGIN = 52;
  const BOTTOM_MARGIN = 64;

  const pages: HTMLCanvasElement[] = [];
  let currentCanvas = document.createElement('canvas');
  let ctx: CanvasRenderingContext2D;
  let cursorY = TOP_MARGIN;

  const createNewPage = () => {
    currentCanvas = document.createElement('canvas');
    currentCanvas.width = PAGE_WIDTH_PX;
    currentCanvas.height = PAGE_HEIGHT_PX;
    const context = currentCanvas.getContext('2d')!;
    // White page background
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, PAGE_WIDTH_PX, PAGE_HEIGHT_PX);
    pages.push(currentCanvas);
    ctx = context;
    cursorY = TOP_MARGIN;
  };

  const ensureSpace = (neededHeight: number, onNewPageHeader?: () => void) => {
    if (cursorY + neededHeight > PAGE_HEIGHT_PX - BOTTOM_MARGIN) {
      createNewPage();
      if (onNewPageHeader) {
        onNewPageHeader();
      }
    }
  };

  const roundRect = (
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill?: string,
    stroke?: string
  ) => {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 1.5;
      c.stroke();
    }
  };

  const truncateText = (c: CanvasRenderingContext2D, text: string, maxWidth: number): string => {
    const clean = String(text ?? '');
    if (c.measureText(clean).width <= maxWidth) return clean;
    let clipped = clean;
    while (clipped.length > 1 && c.measureText(clipped + '…').width > maxWidth) {
      clipped = clipped.slice(0, -1);
    }
    return clipped + '…';
  };

  // Start Page 1
  createNewPage();

  // Top Brand Header Banner
  roundRect(ctx!, MARGIN_X, cursorY, CONTENT_WIDTH, 118, 16, '#18181B');

  // Brand Accent Strip
  roundRect(ctx!, MARGIN_X + 20, cursorY + 22, 54, 54, 12, '#FF6B1A');
  ctx!.fillStyle = '#FFFFFF';
  ctx!.font = '800 26px "Hind Siliguri", "Inter", sans-serif';
  ctx!.textAlign = 'center';
  ctx!.fillText('PF', MARGIN_X + 47, cursorY + 58);

  // Report Title & Subtitle
  ctx!.textAlign = 'left';
  ctx!.fillStyle = '#FFFFFF';
  ctx!.font = '800 28px "Hind Siliguri", "Inter", sans-serif';
  ctx!.fillText(options.reportTitle, MARGIN_X + 92, cursorY + 48);

  ctx!.fillStyle = '#D4D4D8';
  ctx!.font = '500 17px "Hind Siliguri", "Inter", sans-serif';
  ctx!.fillText(options.reportSubtitle, MARGIN_X + 92, cursorY + 78);

  // Right Side Date & Period Metadata
  const nowStr = new Date().toLocaleString('bn-BD', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  ctx!.textAlign = 'right';
  ctx!.fillStyle = '#FF6B1A';
  ctx!.font = '700 16px "Hind Siliguri", "Inter", sans-serif';
  ctx!.fillText(`রিপোর্ট সময়কাল: ${options.periodLabel}`, MARGIN_X + CONTENT_WIDTH - 24, cursorY + 46);

  ctx!.fillStyle = '#A1A1AA';
  ctx!.font = '500 15px "Hind Siliguri", "Inter", sans-serif';
  ctx!.fillText(`তৈরির তারিখ: ${nowStr}`, MARGIN_X + CONTENT_WIDTH - 24, cursorY + 76);

  cursorY += 138;

  // Draw Summary KPI Cards (if provided)
  if (options.summaryCards && options.summaryCards.length > 0) {
    const cards = options.summaryCards;
    const cols = Math.min(4, cards.length);
    const gap = 16;
    const cardW = (CONTENT_WIDTH - gap * (cols - 1)) / cols;
    const cardH = 104;

    ensureSpace(cardH + 24);

    cards.slice(0, 4).forEach((card, idx) => {
      const x = MARGIN_X + idx * (cardW + gap);
      roundRect(ctx!, x, cursorY, cardW, cardH, 12, '#F8FAFC', '#E2E8F0');

      // Top color accent bar
      roundRect(
        ctx!,
        x,
        cursorY,
        cardW,
        6,
        3,
        card.accentColor || '#FF6B1A'
      );

      ctx!.textAlign = 'left';
      ctx!.fillStyle = '#64748B';
      ctx!.font = '700 15px "Hind Siliguri", "Inter", sans-serif';
      ctx!.fillText(truncateText(ctx!, card.label, cardW - 24), x + 14, cursorY + 34);

      ctx!.fillStyle = '#0F172A';
      ctx!.font = '800 24px "Hind Siliguri", "Inter", monospace';
      ctx!.fillText(truncateText(ctx!, card.value, cardW - 24), x + 14, cursorY + 66);

      if (card.subtext) {
        ctx!.fillStyle = '#475569';
        ctx!.font = '500 13px "Hind Siliguri", "Inter", sans-serif';
        ctx!.fillText(truncateText(ctx!, card.subtext, cardW - 24), x + 14, cursorY + 90);
      }
    });

    cursorY += cardH + 28;
  }

  // Draw Each Table Section
  for (const section of options.sections) {
    ensureSpace(120);

    // Section Title Bar
    ctx!.textAlign = 'left';
    ctx!.fillStyle = '#0F172A';
    ctx!.font = '800 21px "Hind Siliguri", "Inter", sans-serif';
    ctx!.fillText(section.title, MARGIN_X, cursorY + 22);

    if (section.subtitle) {
      ctx!.fillStyle = '#64748B';
      ctx!.font = '500 15px "Hind Siliguri", "Inter", sans-serif';
      ctx!.fillText(section.subtitle, MARGIN_X, cursorY + 44);
      cursorY += 56;
    } else {
      cursorY += 34;
    }

    const colCount = section.headers.length;
    const weights =
      section.colWidths && section.colWidths.length === colCount
        ? section.colWidths
        : Array(colCount).fill(1);
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const colPixelWidths = weights.map((w) => (w / totalWeight) * CONTENT_WIDTH);

    const drawTableHeader = () => {
      const headerH = 44;
      roundRect(ctx!, MARGIN_X, cursorY, CONTENT_WIDTH, headerH, 8, '#1E293B');
      ctx!.fillStyle = '#F8FAFC';
      ctx!.font = '700 15px "Hind Siliguri", "Inter", sans-serif';

      let colX = MARGIN_X;
      section.headers.forEach((hText, colIdx) => {
        const w = colPixelWidths[colIdx];
        const align = section.colAlignments?.[colIdx] || 'left';
        const pad = 12;
        if (align === 'right') {
          ctx!.textAlign = 'right';
          ctx!.fillText(truncateText(ctx!, hText, w - pad * 2), colX + w - pad, cursorY + 28);
        } else if (align === 'center') {
          ctx!.textAlign = 'center';
          ctx!.fillText(truncateText(ctx!, hText, w - pad * 2), colX + w / 2, cursorY + 28);
        } else {
          ctx!.textAlign = 'left';
          ctx!.fillText(truncateText(ctx!, hText, w - pad * 2), colX + pad, cursorY + 28);
        }
        colX += w;
      });

      cursorY += headerH;
    };

    drawTableHeader();

    if (section.rows.length === 0) {
      const emptyH = 54;
      roundRect(ctx!, MARGIN_X, cursorY, CONTENT_WIDTH, emptyH, 6, '#F8FAFC', '#E2E8F0');
      ctx!.textAlign = 'center';
      ctx!.fillStyle = '#94A3B8';
      ctx!.font = '500 15px "Hind Siliguri", "Inter", sans-serif';
      ctx!.fillText('কোনো রেকর্ড পাওয়া যায়নি (No records found)', MARGIN_X + CONTENT_WIDTH / 2, cursorY + 33);
      cursorY += emptyH + 28;
      continue;
    }

    const rowH = 42;
    section.rows.forEach((row, rIdx) => {
      ensureSpace(rowH + 8, () => {
        // Repeat section continuation title & table header on new page
        ctx!.textAlign = 'left';
        ctx!.fillStyle = '#475569';
        ctx!.font = '700 16px "Hind Siliguri", "Inter", sans-serif';
        ctx!.fillText(`${section.title} (চলমান পৃষ্ঠা...)`, MARGIN_X, cursorY + 18);
        cursorY += 28;
        drawTableHeader();
      });

      const bg = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx!.fillStyle = bg;
      ctx!.fillRect(MARGIN_X, cursorY, CONTENT_WIDTH, rowH);

      // Subtle bottom row border
      ctx!.strokeStyle = '#E2E8F0';
      ctx!.lineWidth = 1;
      ctx!.beginPath();
      ctx!.moveTo(MARGIN_X, cursorY + rowH);
      ctx!.lineTo(MARGIN_X + CONTENT_WIDTH, cursorY + rowH);
      ctx!.stroke();

      let colX = MARGIN_X;
      row.forEach((cellVal, colIdx) => {
        const w = colPixelWidths[colIdx];
        const align = section.colAlignments?.[colIdx] || 'left';
        const pad = 12;

        ctx!.fillStyle = colIdx === 0 ? '#0F172A' : '#334155';
        ctx!.font =
          colIdx === 0 || align === 'right'
            ? '700 15px "Hind Siliguri", "Inter", sans-serif'
            : '500 15px "Hind Siliguri", "Inter", sans-serif';

        const clipped = truncateText(ctx!, cellVal, w - pad * 2);
        if (align === 'right') {
          ctx!.textAlign = 'right';
          ctx!.fillText(clipped, colX + w - pad, cursorY + 26);
        } else if (align === 'center') {
          ctx!.textAlign = 'center';
          ctx!.fillText(clipped, colX + w / 2, cursorY + 26);
        } else {
          ctx!.textAlign = 'left';
          ctx!.fillText(clipped, colX + pad, cursorY + 26);
        }
        colX += w;
      });

      cursorY += rowH;
    });

    cursorY += 32;
  }

  // Add Footer with Page Numbers to all pages
  const totalPages = pages.length;
  pages.forEach((canvasPage, idx) => {
    const pCtx = canvasPage.getContext('2d')!;
    const footerY = PAGE_HEIGHT_PX - 26;

    pCtx.strokeStyle = '#E2E8F0';
    pCtx.lineWidth = 1;
    pCtx.beginPath();
    pCtx.moveTo(MARGIN_X, footerY - 18);
    pCtx.lineTo(MARGIN_X + CONTENT_WIDTH, footerY - 18);
    pCtx.stroke();

    pCtx.textAlign = 'left';
    pCtx.fillStyle = '#64748B';
    pCtx.font = '500 13px "Hind Siliguri", "Inter", sans-serif';
    pCtx.fillText(
      options.footerNote ||
        'PenguFood Admin Official Accounting & Payout Statement • স্বয়ংক্রিয়ভাবে জেনারেটেড পিডিএফ রিপোর্ট',
      MARGIN_X,
      footerY
    );

    pCtx.textAlign = 'right';
    pCtx.font = '700 13px "Hind Siliguri", "Inter", sans-serif';
    pCtx.fillText(
      `পৃষ্ঠা ${idx + 1} / ${totalPages}`,
      MARGIN_X + CONTENT_WIDTH,
      footerY
    );
  });

  // Assemble into multi-page A4 jsPDF document
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pdfWidthMm = pdf.internal.pageSize.getWidth();
  const pdfHeightMm = pdf.internal.pageSize.getHeight();

  pages.forEach((canvasPage, idx) => {
    if (idx > 0) {
      pdf.addPage();
    }
    const imgData = canvasPage.toDataURL('image/jpeg', 0.95);
    pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidthMm, pdfHeightMm);
  });

  const cleanFileName = options.filename.endsWith('.pdf')
    ? options.filename
    : `${options.filename}.pdf`;
  pdf.save(cleanFileName);
}
