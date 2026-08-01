export type CsvCandidate = {
  name?: string;
  secret: string;
  line: number;
};

type CsvRow = {
  values: string[];
  line: number;
};

const SECRET_HEADERS = new Set([
  "secret",
  "key",
  "otpsecret",
  "totpsecret",
  "otpauth",
  "otpauthurl",
  "uri"
]);
const NAME_HEADERS = new Set([
  "name",
  "label",
  "account",
  "title",
  "service",
  "issuer"
]);

function normalizedHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]/g, "");
}

function countDelimiter(line: string, delimiter: string): number {
  let inQuotes = false;
  let count = 0;

  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '"') {
      if (inQuotes && line[index + 1] === '"') {
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && line[index] === delimiter) {
      count += 1;
    }
  }

  return count;
}

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/, 1)[0] ?? "";
  const options = [",", ";", "\t"];
  return options.reduce((best, option) =>
    countDelimiter(sample, option) > countDelimiter(sample, best)
      ? option
      : best
  );
}

function parseRows(rawText: string): CsvRow[] {
  const text = rawText.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(text);
  const rows: CsvRow[] = [];
  let values: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;
  let rowLine = 1;

  const commitRow = () => {
    values.push(field.trim());
    if (values.some((value) => value.length > 0)) {
      rows.push({ values, line: rowLine });
    }
    values = [];
    field = "";
    rowLine = line;
  };

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (character === '"') {
      if (inQuotes && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (!inQuotes && character === delimiter) {
      values.push(field.trim());
      field = "";
      continue;
    }

    if (!inQuotes && (character === "\n" || character === "\r")) {
      if (character === "\r" && text[index + 1] === "\n") {
        index += 1;
      }
      line += 1;
      commitRow();
      rowLine = line;
      continue;
    }

    if (character === "\n") line += 1;
    field += character;
  }

  if (inQuotes) {
    throw new Error("The CSV contains an unclosed quoted value.");
  }

  if (field.length > 0 || values.length > 0) {
    commitRow();
  }

  return rows;
}

function looksLikeSecret(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.toLowerCase().startsWith("otpauth://")) return true;
  const normalized = trimmed.toUpperCase().replace(/[\s=-]/g, "");
  return normalized.length >= 8 && /^[A-Z2-7]+$/.test(normalized);
}

export function parseCsvCandidates(text: string): CsvCandidate[] {
  if (!text.trim()) {
    throw new Error("Paste CSV data or choose a CSV file first.");
  }

  const rows = parseRows(text);
  if (rows.length === 0) {
    throw new Error("No CSV rows were found.");
  }

  const headers = rows[0].values.map(normalizedHeader);
  const secretIndex = headers.findIndex((header) => SECRET_HEADERS.has(header));
  const nameIndex = headers.findIndex((header) => NAME_HEADERS.has(header));
  const dataRows = secretIndex >= 0 ? rows.slice(1) : rows;
  const candidates: CsvCandidate[] = [];

  for (const row of dataRows) {
    if (secretIndex >= 0) {
      const secret = row.values[secretIndex]?.trim() ?? "";
      if (!secret) continue;
      const name =
        nameIndex >= 0 ? row.values[nameIndex]?.trim() || undefined : undefined;
      candidates.push({ name, secret, line: row.line });
      continue;
    }

    if (row.values.length === 1) {
      candidates.push({ secret: row.values[0].trim(), line: row.line });
      continue;
    }

    const first = row.values[0]?.trim() ?? "";
    const second = row.values[1]?.trim() ?? "";
    const secretFirst = looksLikeSecret(first) && !looksLikeSecret(second);

    candidates.push({
      name: (secretFirst ? second : first) || undefined,
      secret: secretFirst ? first : second,
      line: row.line
    });
  }

  if (candidates.length === 0) {
    throw new Error("No secret values were found in the CSV.");
  }

  return candidates;
}
