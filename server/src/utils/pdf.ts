import fs from 'node:fs';
import PDFDocument from 'pdfkit';

export interface PdfDocumentSpec {
  title: string;
  subtitle?: string;
  author?: string;
  category?: string;
  tags?: string[];
  body: string;
}

const FONT_CANDIDATES = {
  regular: [
    'C:\\Windows\\Fonts\\segoeui.ttf',
    'C:\\Windows\\Fonts\\arial.ttf',
    'C:\\Windows\\Fonts\\tahoma.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  ],
  bold: [
    'C:\\Windows\\Fonts\\segoeuib.ttf',
    'C:\\Windows\\Fonts\\arialbd.ttf',
    'C:\\Windows\\Fonts\\tahomabd.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  ],
  italic: [
    'C:\\Windows\\Fonts\\segoeuii.ttf',
    'C:\\Windows\\Fonts\\ariali.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf',
  ],
};

function findFirstFont(candidates: string[]): string | null {
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Generates a real, standards-compliant, A4 formatted Vietnamese Unicode PDF buffer
 * styled with the Unimentor academic brand (#0A5C36 Deep Pine Green & #FF69B4 Accent).
 */
export function buildUnimentorPdfBuffer(spec: PdfDocumentSpec): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 54, bottom: 54, left: 52, right: 52 },
      bufferPages: true,
      info: {
        Title: spec.title,
        Author: spec.author || 'Unimentor Academic Platform',
        Subject: spec.subtitle || spec.category || 'Tài liệu học thuật Unimentor',
        Keywords: (spec.tags || ['Unimentor', 'SynapseOne']).join(', '),
        Creator: 'Unimentor PDF Engine',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const regularPath = findFirstFont(FONT_CANDIDATES.regular);
    const boldPath = findFirstFont(FONT_CANDIDATES.bold);
    const italicPath = findFirstFont(FONT_CANDIDATES.italic);

    const fontRegular = regularPath ? 'UniRegular' : 'Helvetica';
    const fontBold = boldPath ? 'UniBold' : 'Helvetica-Bold';
    const fontItalic = italicPath ? 'UniItalic' : 'Helvetica-Oblique';

    if (regularPath) doc.registerFont('UniRegular', regularPath);
    if (boldPath) doc.registerFont('UniBold', boldPath);
    if (italicPath) doc.registerFont('UniItalic', italicPath);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - doc.page.margins.left - doc.page.margins.right;

    // --- Header Banner ---
    doc.save();
    doc.rect(0, 0, pageWidth, 108).fill('#0A5C36');
    doc.rect(0, 104, pageWidth, 4).fill('#FF69B4');

    doc
      .font(fontBold)
      .fontSize(10)
      .fillColor('#A7F3D0')
      .text('UNIMENTOR · NỀN TẢNG CỐ VẤN HỌC THUẬT 1–1 (SYNAPSEONE)', doc.page.margins.left, 22, {
        width: contentWidth,
      });

    doc
      .font(fontBold)
      .fontSize(17)
      .fillColor('#FFFFFF')
      .text(stripInlineMarkdown(spec.title), doc.page.margins.left, 40, {
        width: contentWidth,
        lineGap: 2,
      });

    if (spec.subtitle) {
      doc
        .font(fontRegular)
        .fontSize(9.5)
        .fillColor('#E6F4EE')
        .text(stripInlineMarkdown(spec.subtitle), doc.page.margins.left, 82, {
          width: contentWidth,
          ellipsis: true,
        });
    }
    doc.restore();

    doc.y = 124;

    // --- Metadata Box ---
    const metaLines: string[] = [];
    if (spec.author) metaLines.push(`Tác giả / Cố vấn: ${spec.author}`);
    if (spec.category) metaLines.push(`Phân loại: ${spec.category}`);
    metaLines.push(`Định dạng chuẩn: PDF Học thuật · Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}`);
    if (spec.tags?.length) metaLines.push(`Chủ đề: ${spec.tags.join('  ·  ')}`);

    const metaTop = doc.y;
    const metaHeight = metaLines.length * 15 + 18;
    doc.save();
    doc.roundedRect(doc.page.margins.left, metaTop, contentWidth, metaHeight, 8).fillAndStroke('#F4F9F6', '#D2E4DE');
    doc.restore();

    doc.y = metaTop + 9;
    for (const line of metaLines) {
      doc
        .font(fontRegular)
        .fontSize(9)
        .fillColor('#2E4A42')
        .text(line, doc.page.margins.left + 14, doc.y, { width: contentWidth - 28 });
    }
    doc.y = metaTop + metaHeight + 16;

    // --- Markdown Body Renderer ---
    const rawLines = spec.body.replace(/\r\n/g, '\n').split('\n');
    let inCodeBlock = false;
    let codeLines: string[] = [];

    const ensureSpace = (minHeight: number) => {
      if (doc.y + minHeight > doc.page.height - doc.page.margins.bottom - 18) {
        doc.addPage();
      }
    };

    const flushCodeBlock = () => {
      if (codeLines.length === 0) return;
      const snippet = codeLines.join('\n').trim();
      codeLines = [];
      if (!snippet) return;
      ensureSpace(48);
      const startY = doc.y;
      doc.font(fontRegular).fontSize(8.2);
      const textHeight = doc.heightOfString(snippet, { width: contentWidth - 20 });
      const boxHeight = Math.min(textHeight + 16, 260);
      if (startY + boxHeight > doc.page.height - doc.page.margins.bottom - 18) {
        doc.addPage();
      }
      const boxY = doc.y;
      doc.save();
      doc.roundedRect(doc.page.margins.left, boxY, contentWidth, boxHeight, 6).fillAndStroke('#F5F8F7', '#D2E4DE');
      doc.restore();
      doc
        .font(fontRegular)
        .fontSize(8.2)
        .fillColor('#1E3A33')
        .text(snippet, doc.page.margins.left + 10, boxY + 8, {
          width: contentWidth - 20,
          height: boxHeight - 14,
        });
      doc.y = boxY + boxHeight + 10;
    };

    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();

      if (trimmed.startsWith('```')) {
        if (inCodeBlock) {
          flushCodeBlock();
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
          codeLines = [];
        }
        continue;
      }

      if (inCodeBlock) {
        codeLines.push(rawLine.replace(/\t/g, '  '));
        continue;
      }

      if (!trimmed) {
        doc.moveDown(0.35);
        continue;
      }

      if (trimmed === '---' || trimmed === '***') {
        ensureSpace(16);
        doc
          .moveTo(doc.page.margins.left, doc.y + 4)
          .lineTo(pageWidth - doc.page.margins.right, doc.y + 4)
          .lineWidth(0.75)
          .strokeColor('#D2E4DE')
          .stroke();
        doc.y += 12;
        continue;
      }

      // Headings
      if (trimmed.startsWith('# ')) {
        ensureSpace(34);
        doc.moveDown(0.3);
        doc
          .font(fontBold)
          .fontSize(14)
          .fillColor('#0A5C36')
          .text(stripInlineMarkdown(trimmed.slice(2)), doc.page.margins.left, doc.y, { width: contentWidth });
        doc
          .moveTo(doc.page.margins.left, doc.y + 2)
          .lineTo(doc.page.margins.left + 72, doc.y + 2)
          .lineWidth(2)
          .strokeColor('#FF69B4')
          .stroke();
        doc.y += 8;
        continue;
      }

      if (trimmed.startsWith('## ')) {
        ensureSpace(28);
        doc.moveDown(0.4);
        doc
          .font(fontBold)
          .fontSize(12)
          .fillColor('#0A5C36')
          .text(stripInlineMarkdown(trimmed.slice(3)), doc.page.margins.left, doc.y, { width: contentWidth });
        doc.moveDown(0.2);
        continue;
      }

      if (trimmed.startsWith('### ')) {
        ensureSpace(24);
        doc.moveDown(0.25);
        doc
          .font(fontBold)
          .fontSize(10.5)
          .fillColor('#08211B')
          .text(stripInlineMarkdown(trimmed.slice(4)), doc.page.margins.left, doc.y, { width: contentWidth });
        doc.moveDown(0.15);
        continue;
      }

      // Markdown table row (skip separator rows like |---|---|)
      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        if (/^\|[\s:-]+(\|[\s:-]+)*\|$/.test(trimmed)) continue;
        const cells = trimmed
          .slice(1, -1)
          .split('|')
          .map((c) => stripInlineMarkdown(c.trim()));
        ensureSpace(20);
        doc
          .font(fontRegular)
          .fontSize(8.8)
          .fillColor('#1E293B')
          .text(`• ${cells.join('  —  ')}`, doc.page.margins.left + 6, doc.y, {
            width: contentWidth - 6,
            lineGap: 2,
          });
        doc.moveDown(0.15);
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('> ')) {
        ensureSpace(24);
        const qText = stripInlineMarkdown(trimmed.slice(2));
        const qY = doc.y;
        doc.font(fontItalic).fontSize(9.5);
        const qH = doc.heightOfString(qText, { width: contentWidth - 18 });
        doc.save();
        doc.rect(doc.page.margins.left, qY, 3, qH + 6).fill('#FF69B4');
        doc.restore();
        doc
          .font(fontItalic)
          .fontSize(9.5)
          .fillColor('#3F5952')
          .text(qText, doc.page.margins.left + 12, qY + 2, { width: contentWidth - 18, lineGap: 2 });
        doc.y = Math.max(doc.y, qY + qH + 10);
        continue;
      }

      // Bullet / Numbered list
      if (/^[-*•]\s+/.test(trimmed)) {
        ensureSpace(18);
        const text = stripInlineMarkdown(trimmed.replace(/^[-*•]\s+/, ''));
        doc
          .font(fontRegular)
          .fontSize(9.6)
          .fillColor('#08211B')
          .text(`•  ${text}`, doc.page.margins.left + 10, doc.y, { width: contentWidth - 10, lineGap: 2.5 });
        doc.moveDown(0.15);
        continue;
      }

      if (/^\d+\.\s+/.test(trimmed)) {
        ensureSpace(18);
        const text = stripInlineMarkdown(trimmed);
        doc
          .font(fontRegular)
          .fontSize(9.6)
          .fillColor('#08211B')
          .text(text, doc.page.margins.left + 6, doc.y, { width: contentWidth - 6, lineGap: 2.5 });
        doc.moveDown(0.15);
        continue;
      }

      // Regular paragraph
      ensureSpace(18);
      doc
        .font(fontRegular)
        .fontSize(9.8)
        .fillColor('#1E293B')
        .text(stripInlineMarkdown(trimmed), doc.page.margins.left, doc.y, {
          width: contentWidth,
          lineGap: 2.5,
        });
      doc.moveDown(0.2);
    }

    if (inCodeBlock) flushCodeBlock();

    // --- Page Footers with Page Numbers ---
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const footerY = doc.page.height - 34;
      doc
        .moveTo(doc.page.margins.left, footerY - 6)
        .lineTo(pageWidth - doc.page.margins.right, footerY - 6)
        .lineWidth(0.5)
        .strokeColor('#D2E4DE')
        .stroke();
      doc
        .font(fontRegular)
        .fontSize(8)
        .fillColor('#64748B')
        .text('Unimentor · Tài liệu chuẩn định dạng PDF (SynapseOne Tier-1 PaaS)', doc.page.margins.left, footerY, {
          width: contentWidth / 2,
          lineBreak: false,
        });
      doc
        .font(fontBold)
        .fontSize(8)
        .fillColor('#0A5C36')
        .text(`Trang ${i + 1} / ${range.count}`, doc.page.margins.left + contentWidth / 2, footerY, {
          width: contentWidth / 2,
          align: 'right',
          lineBreak: false,
        });
    }

    doc.end();
  });
}

export function formatFileSizeKb(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
