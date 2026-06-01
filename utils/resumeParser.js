const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

const MAX_CHARS = 15000;

const ALLOWED_MIME = new Set([
  'application/pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const ALLOWED_EXT = new Set(['.pdf', '.txt', '.docx']);

function getExtension(filename = '') {
  const dot = filename.lastIndexOf('.');
  return dot >= 0 ? filename.slice(dot).toLowerCase() : '';
}

function normalizeText(text) {
  return text.replace(/\r\n/g, '\n').replace(/\s+\n/g, '\n').trim().slice(0, MAX_CHARS);
}

async function extractFromPdf(buffer) {
  const data = await pdfParse(buffer);
  return normalizeText(data.text || '');
}

async function extractFromDocx(buffer) {
  const result = await mammoth.extractRawText({ buffer });
  return normalizeText(result.value || '');
}

function extractFromTxt(buffer) {
  return normalizeText(buffer.toString('utf8'));
}

async function extractResumeText(file) {
  if (!file || !file.buffer?.length) {
    throw new Error('No resume file provided');
  }

  const ext = getExtension(file.originalname);
  const mime = file.mimetype;

  if (!ALLOWED_EXT.has(ext) && !ALLOWED_MIME.has(mime)) {
    throw new Error(
      'Unsupported file type. Please upload a PDF, TXT, or DOCX resume.'
    );
  }

  let text = '';

  if (ext === '.pdf' || mime === 'application/pdf') {
    text = await extractFromPdf(file.buffer);
  } else if (
    ext === '.docx' ||
    mime ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    text = await extractFromDocx(file.buffer);
  } else {
    text = extractFromTxt(file.buffer);
  }

  if (!text || text.length < 50) {
    throw new Error(
      'Could not extract enough text from the resume. Try a different file or ensure the PDF is text-based (not scanned images only).'
    );
  }

  return text;
}

module.exports = {
  extractResumeText,
  ALLOWED_EXT: Array.from(ALLOWED_EXT),
};
