import { jsPDF } from 'jspdf';
import type { AlbumImage, AlbumPageDesign } from '../types/album';

const PAGE_WIDTH = 420;
const PAGE_HEIGHT = 560;
const PAGE_MARGIN = 0;

type ExportAlbumPdfInput = {
  productTitle: string;
  albumOption: string;
  coverTitle: string;
  coverSubtitle: string;
  coverStyle: string;
  coverImage?: AlbumImage;
  pageDesigns: AlbumPageDesign[];
};

function safeFileName(value: string) {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'album-design'
  );
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'JPEG';
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unable to load image for PDF export.'));
    image.src = src;
  });
}

async function getCoverFittedImage(src: string, width: number, height: number) {
  const image = await loadImage(src);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * 2);
  canvas.height = Math.round(height * 2);

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Unable to prepare image canvas for PDF export.');
  }

  const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  const drawX = (canvas.width - drawWidth) / 2;
  const drawY = (canvas.height - drawHeight) / 2;

  context.drawImage(image, drawX, drawY, drawWidth, drawHeight);
  return canvas.toDataURL('image/jpeg', 0.92);
}

function addWrappedText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  options?: { align?: 'left' | 'center' | 'right'; maxLines?: number }
) {
  const lines = doc.splitTextToSize(text, maxWidth) as string[];
  const limitedLines = options?.maxLines ? lines.slice(0, options.maxLines) : lines;

  limitedLines.forEach((line, index) => {
    doc.text(line, x, y + index * lineHeight, { align: options?.align ?? 'left' });
  });

  return y + limitedLines.length * lineHeight;
}

async function addCoverPage(
  doc: jsPDF,
  input: ExportAlbumPdfInput,
  type: 'front' | 'back'
) {
  const style = input.coverStyle.toLowerCase();

  doc.setFillColor(250, 243, 234);
  doc.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, 'F');

  if (type === 'front' && input.coverImage?.src) {
    const fittedCover = await getCoverFittedImage(input.coverImage.src, PAGE_WIDTH, PAGE_HEIGHT);
    doc.addImage(fittedCover, 'JPEG', 0, 0, PAGE_WIDTH, PAGE_HEIGHT);
  } else {
    doc.setFillColor(226, 207, 184);
    doc.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, 'F');
    doc.setFillColor(190, 161, 132);
    doc.circle(PAGE_WIDTH * 0.78, PAGE_HEIGHT * 0.18, 96, 'F');
    doc.setFillColor(244, 232, 216);
    doc.circle(PAGE_WIDTH * 0.22, PAGE_HEIGHT * 0.82, 124, 'F');
  }

  if (type === 'front') {
    const boxX = style === 'editorial' ? 28 : 28;
    const boxW = style === 'editorial' ? PAGE_WIDTH * 0.7 : PAGE_WIDTH - 56;
    const boxH = style === 'modern' ? PAGE_HEIGHT - 56 : 148;
    const boxY = style === 'minimal' ? PAGE_HEIGHT / 2 - 74 : style === 'modern' ? 28 : PAGE_HEIGHT - boxH - 28;

    if (style === 'minimal') {
      doc.setFillColor(255, 255, 255);
    } else {
      doc.setFillColor(18, 24, 36);
    }
    doc.setGState(doc.GState({ opacity: 0.82 }));
    doc.roundedRect(boxX, boxY, boxW, boxH, 18, 18, 'F');
    doc.setGState(doc.GState({ opacity: 1 }));

    const darkText = style === 'minimal';
    doc.setTextColor(darkText ? 21 : 242, darkText ? 32 : 210, darkText ? 51 : 163);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(input.coverStyle.toUpperCase(), boxX + boxW / 2, boxY + 32, { align: 'center' });

    doc.setTextColor(darkText ? 21 : 255, darkText ? 32 : 255, darkText ? 51 : 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(28);
    const title = input.coverTitle || input.productTitle;
    const titleStart = boxY + 72;
    addWrappedText(doc, title, boxX + boxW / 2, titleStart, boxW - 44, 31, {
      align: 'center',
      maxLines: 2,
    });

    if (input.coverSubtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.text(input.coverSubtitle, boxX + boxW / 2, Math.min(boxY + boxH - 26, titleStart + 72), {
        align: 'center',
      });
    }

    return;
  }

  doc.setTextColor(21, 32, 51);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('SAFARNAMA BOOKS', PAGE_WIDTH / 2, PAGE_HEIGHT / 2 - 42, { align: 'center' });

  doc.setFontSize(27);
  addWrappedText(doc, input.productTitle, PAGE_WIDTH / 2, PAGE_HEIGHT / 2, PAGE_WIDTH - 72, 31, {
    align: 'center',
    maxLines: 2,
  });

  doc.setTextColor(96, 84, 72);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(input.albumOption || 'Custom photo album', PAGE_WIDTH / 2, PAGE_HEIGHT / 2 + 78, { align: 'center' });
}

function addBlankPage(doc: jsPDF, title: string, pageNumber: number) {
  doc.setFillColor(255, 250, 243);
  doc.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, 'F');
  doc.setDrawColor(217, 200, 173);
  doc.setLineDashPattern([8, 8], 0);
  doc.rect(24, 24, PAGE_WIDTH - 48, PAGE_HEIGHT - 48, 'S');
  doc.setLineDashPattern([], 0);

  doc.setTextColor(117, 105, 93);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(title || `Page ${pageNumber}`, PAGE_WIDTH / 2, PAGE_HEIGHT / 2 - 6, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('No design saved yet', PAGE_WIDTH / 2, PAGE_HEIGHT / 2 + 18, { align: 'center' });
}

function addDesignedPage(doc: jsPDF, page: AlbumPageDesign, pageNumber: number) {
  if (!page.previewSrc) {
    addBlankPage(doc, page.title, pageNumber);
    return;
  }

  doc.setFillColor(255, 250, 243);
  doc.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, 'F');

  const format = getImageFormat(page.previewSrc);
  doc.addImage(page.previewSrc, format, PAGE_MARGIN, PAGE_MARGIN, PAGE_WIDTH, PAGE_HEIGHT);
}

export async function downloadAlbumDesignPdf(input: ExportAlbumPdfInput) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: [PAGE_WIDTH, PAGE_HEIGHT],
    compress: true,
  });

  await addCoverPage(doc, input, 'front');

  input.pageDesigns.forEach((page, index) => {
    doc.addPage([PAGE_WIDTH, PAGE_HEIGHT], 'portrait');
    addDesignedPage(doc, page, index + 1);
  });

  doc.addPage([PAGE_WIDTH, PAGE_HEIGHT], 'portrait');
  await addCoverPage(doc, input, 'back');

  const fileName = `${safeFileName(input.coverTitle || input.productTitle)}-preview.pdf`;
  doc.save(fileName);
}
