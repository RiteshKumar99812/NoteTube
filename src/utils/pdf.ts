import { jsPDF } from 'jspdf';
import type { VideoNotes } from '../types/notes';

// ---------------------------------------------------------------------------
// Colour palette
// ---------------------------------------------------------------------------
const C = {
  red:        [220, 38, 38]  as [number,number,number],
  redLight:   [254, 226, 226] as [number,number,number],
  dark:       [15,  23,  42]  as [number,number,number],
  mid:        [71,  85, 105]  as [number,number,number],
  muted:      [148,163,184]  as [number,number,number],
  border:     [226,232,240]  as [number,number,number],
  bg:         [248,250,252]  as [number,number,number],
  white:      [255,255,255]  as [number,number,number],
  teal:       [15, 118,110]  as [number,number,number],
  tealLight:  [204,251,241]  as [number,number,number],
  amber:      [180,120,  0]  as [number,number,number],
  amberLight: [254,243,199]  as [number,number,number],
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function formatDuration(s: number): string {
  if (!s) return '';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function generateNotesPdf(notes: VideoNotes, videoId: string): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });

  const W  = doc.internal.pageSize.getWidth();   // 595
  const H  = doc.internal.pageSize.getHeight();  // 842
  const ML = 48;   // left margin
  const MR = 48;   // right margin
  const CW = W - ML - MR;
  const BOTTOM = H - 40;

  let y = 0;
  let page = 1;

  // -------------------------------------------------------------------------
  // Page management
  // -------------------------------------------------------------------------
  function newPage() {
    doc.addPage();
    page++;
    y = 56;
    // subtle header line
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.5);
    doc.line(ML, 36, W - MR, 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...C.muted);
    doc.text('NoteTube', ML, 28);
    const titleShort = notes.title.length > 60 ? notes.title.slice(0, 57) + '…' : notes.title;
    doc.text(titleShort, ML + 36, 28);
  }

  function need(h: number) {
    if (y + h > BOTTOM) newPage();
  }

  // -------------------------------------------------------------------------
  // Cover page
  // -------------------------------------------------------------------------

  // Top colour bar
  doc.setFillColor(...C.red);
  doc.rect(0, 0, W, 6, 'F');

  // Brand strip
  doc.setFillColor(...C.dark);
  doc.rect(0, 6, W, 44, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...C.white);
  doc.text('NoteTube', ML, 33);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...C.muted);
  doc.text('AI-generated lecture study guide', ML + 54, 33);

  const dateStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  doc.text(dateStr, W - MR - doc.getTextWidth(dateStr), 33);

  y = 76;

  // Title block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...C.dark);
  const titleLines = doc.splitTextToSize(notes.title, CW);
  doc.text(titleLines, ML, y);
  y += titleLines.length * 28 + 6;

  // Meta row
  const platform = (notes.platform || 'youtube').toUpperCase();
  const dur = notes.duration_seconds ? formatDuration(notes.duration_seconds) : '';
  const metaParts = [platform, videoId, dur].filter(Boolean).join('  ·  ');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...C.muted);
  doc.text(metaParts, ML, y);
  y += 20;

  // Divider
  doc.setDrawColor(...C.red);
  doc.setLineWidth(2);
  doc.line(ML, y, ML + 60, y);
  doc.setLineWidth(0.5);
  doc.setDrawColor(...C.border);
  doc.line(ML + 62, y, W - MR, y);
  y += 24;

  // -------------------------------------------------------------------------
  // TL;DR box
  // -------------------------------------------------------------------------
  need(80);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...C.red);
  doc.text('TL;DR', ML, y);
  y += 12;

  const tldrLines = doc.splitTextToSize(notes.tldr, CW - 24);
  const tldrH = tldrLines.length * 13 + 20;
  doc.setFillColor(...C.bg);
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.5);
  doc.roundedRect(ML, y, CW, tldrH, 4, 4, 'FD');
  // left accent
  doc.setFillColor(...C.red);
  doc.roundedRect(ML, y, 3, tldrH, 1.5, 1.5, 'F');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...C.mid);
  doc.text(tldrLines, ML + 14, y + 13);
  y += tldrH + 24;

  // -------------------------------------------------------------------------
  // Stats strip (concepts / glossary / questions / duration)
  // -------------------------------------------------------------------------
  need(50);
  const stats = [
    { label: 'Key Concepts',  value: String(notes.key_concepts?.length  || 0) },
    { label: 'Glossary Terms', value: String(notes.glossary?.length      || 0) },
    { label: 'Quiz Questions', value: String(notes.revision_questions?.length || 0) },
    ...(dur ? [{ label: 'Duration', value: dur }] : []),
  ];

  const statW = CW / stats.length;
  stats.forEach((s, i) => {
    const sx = ML + i * statW;
    doc.setFillColor(...C.bg);
    doc.setDrawColor(...C.border);
    doc.roundedRect(sx, y, statW - 6, 36, 3, 3, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...C.dark);
    const vw = doc.getTextWidth(s.value);
    doc.text(s.value, sx + (statW - 6) / 2 - vw / 2, y + 16);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...C.muted);
    const lw = doc.getTextWidth(s.label);
    doc.text(s.label, sx + (statW - 6) / 2 - lw / 2, y + 29);
  });
  y += 50;

  // -------------------------------------------------------------------------
  // Section header helper
  // -------------------------------------------------------------------------
  function sectionHeader(title: string, accent: [number,number,number] = C.dark) {
    need(32);
    doc.setFillColor(...accent);
    doc.rect(ML, y, 3, 16, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...accent);
    doc.text(title, ML + 10, y + 11.5);
    y += 22;
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.3);
    doc.line(ML, y, W - MR, y);
    y += 10;
  }

  // -------------------------------------------------------------------------
  // Key Concepts
  // -------------------------------------------------------------------------
  if (notes.key_concepts?.length) {
    sectionHeader('KEY CONCEPTS', C.dark);

    notes.key_concepts.forEach((concept, idx) => {
      need(50);

      // Concept row
      const topicLabel = `Topic ${String(idx + 1).padStart(2, '0')}`;
      const tagW = doc.getTextWidth(topicLabel) + 12;

      // Coloured topic tag
      const tagColor: [number,number,number] = idx % 3 === 0 ? C.red : idx % 3 === 1 ? C.teal : C.amber;
      const tagBg: [number,number,number]    = idx % 3 === 0 ? C.redLight : idx % 3 === 1 ? C.tealLight : C.amberLight;
      doc.setFillColor(...tagBg);
      doc.roundedRect(ML, y - 1, tagW, 14, 3, 3, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...tagColor);
      doc.text(topicLabel, ML + 6, y + 9.5);

      // Heading
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...C.dark);
      const headingX = ML + tagW + 8;
      const headingLines = doc.splitTextToSize(concept.heading, CW - tagW - 8 - (concept.timestamp ? 55 : 0));
      doc.text(headingLines, headingX, y + 9.5);

      // Timestamp badge
      if (concept.timestamp) {
        const tsText = `▶  ${concept.timestamp}`;
        const tsW = doc.getTextWidth(tsText) + 10;
        doc.setFillColor(...C.dark);
        doc.roundedRect(W - MR - tsW, y - 1, tsW, 14, 3, 3, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(...C.white);
        doc.text(tsText, W - MR - tsW + 5, y + 9.5);
      }

      y += headingLines.length * 13 + 8;

      // Bullets
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...C.mid);

      concept.bullets.forEach((bullet) => {
        const bulletLines = doc.splitTextToSize(bullet, CW - 20);
        need(bulletLines.length * 13 + 6);
        doc.setFillColor(...C.red);
        doc.circle(ML + 7, y + 3, 2, 'F');
        doc.text(bulletLines, ML + 16, y + 5.5);
        y += bulletLines.length * 13 + 3;
      });

      // Bottom line between concepts
      y += 6;
      if (idx < notes.key_concepts.length - 1) {
        doc.setDrawColor(...C.border);
        doc.setLineWidth(0.3);
        doc.line(ML, y, W - MR, y);
        y += 8;
      }
    });

    y += 16;
  }

  // -------------------------------------------------------------------------
  // Glossary
  // -------------------------------------------------------------------------
  if (notes.glossary?.length) {
    sectionHeader('GLOSSARY', C.teal);

    // Two-column layout
    const colW = (CW - 10) / 2;
    const leftX = ML;
    const rightX = ML + colW + 10;
    let leftY = y;
    let rightY = y;
    let col = 0;

    notes.glossary.forEach((item) => {
      const termLines = doc.splitTextToSize(item.term, colW - 16);
      const defLines  = doc.splitTextToSize(item.definition, colW - 16);
      const itemH = termLines.length * 12 + defLines.length * 11 + 20;
      const cx = col === 0 ? leftX : rightX;
      let cy = col === 0 ? leftY : rightY;

      if (cy + itemH > BOTTOM) {
        newPage();
        leftY = y;
        rightY = y;
        cy = y;
      }

      doc.setFillColor(...C.bg);
      doc.setDrawColor(...C.border);
      doc.setLineWidth(0.3);
      doc.roundedRect(cx, cy, colW, itemH, 3, 3, 'FD');
      doc.setFillColor(...C.teal);
      doc.roundedRect(cx, cy, 3, itemH, 1.5, 1.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...C.dark);
      doc.text(termLines, cx + 10, cy + 12);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...C.mid);
      doc.text(defLines, cx + 10, cy + termLines.length * 12 + 14);

      if (col === 0) {
        leftY += itemH + 6;
        col = 1;
      } else {
        rightY += itemH + 6;
        col = 0;
      }
    });

    y = Math.max(leftY, rightY) + 16;
  }

  // -------------------------------------------------------------------------
  // Revision Quiz
  // -------------------------------------------------------------------------
  if (notes.revision_questions?.length) {
    sectionHeader('REVISION QUIZ', C.amber);

    notes.revision_questions.forEach((q, idx) => {
      const qLines = doc.splitTextToSize(`${idx + 1}.  ${q.question}`, CW - 16);
      const aLines = doc.splitTextToSize(q.answer, CW - 24);
      const blockH = qLines.length * 13 + aLines.length * 12 + 36;
      need(blockH);

      // Question
      doc.setFillColor(...C.amberLight);
      doc.setDrawColor(251, 191, 36);
      doc.setLineWidth(0.5);
      doc.roundedRect(ML, y, CW, qLines.length * 13 + 16, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...C.dark);
      doc.text(qLines, ML + 10, y + 11);
      y += qLines.length * 13 + 20;

      // Answer
      doc.setFillColor(...C.bg);
      doc.setDrawColor(...C.border);
      doc.roundedRect(ML, y, CW, aLines.length * 12 + 16, 3, 3, 'FD');
      doc.setFillColor(...C.teal);
      doc.roundedRect(ML, y, 3, aLines.length * 12 + 16, 1.5, 1.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(...C.teal);
      doc.text('ANSWER', ML + 10, y + 9);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...C.mid);
      doc.text(aLines, ML + 10, y + 19);
      y += aLines.length * 12 + 22;
    });
  }

  // -------------------------------------------------------------------------
  // Footer on every page
  // -------------------------------------------------------------------------
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.3);
    doc.line(ML, H - 30, W - MR, H - 30);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...C.muted);
    doc.text('NoteTube  •  AI Lecture Study Guide', ML, H - 18);
    const pn = `${i} / ${totalPages}`;
    doc.text(pn, W - MR - doc.getTextWidth(pn), H - 18);
  }

  // -------------------------------------------------------------------------
  // Save
  // -------------------------------------------------------------------------
  const cleanTitle = notes.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || `notetube-${videoId}`;
  doc.save(`${cleanTitle}.pdf`);
}
