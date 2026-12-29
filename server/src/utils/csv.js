/**
 * Pure CSV parsing and formula-injection-safe CSV serialization helpers.
 */

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Escapes a single cell for CSV output and neutralizes spreadsheet formula injection.
 *
 * @param {unknown} value
 * @returns {string}
 */
function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Converts headers + rows of objects/arrays into a safe CSV string.
 */
function toSafeCsv(headers, rows) {
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const row of rows) {
    const cells = Array.isArray(row) ? row : headers.map((h) => row[h]);
    lines.push(cells.map(sanitizeCsvCell).join(','));
  }
  return lines.join('\r\n');
}

/**
 * Parses CSV text into { headers: string[], rows: string[][] }.
 * Handles quoted values, escaped quotes (""), and CRLF/LF newlines.
 */
function parseCsv(csvText) {
  const text = String(csvText || '').replace(/^\uFEFF/, '');
  const records = [];
  let currentRow = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      currentRow.push(currentField);
      if (currentRow.some((c) => c.trim() !== '')) {
        records.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      if (currentRow.some((c) => c.trim() !== '')) {
        records.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((c) => c.trim() !== '')) {
      records.push(currentRow);
    }
  }

  if (records.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = records[0].map((h) => h.trim());
  const rows = records.slice(1);
  return { headers, rows };
}

module.exports = {
  sanitizeCsvCell,
  toSafeCsv,
  parseCsv,
};
