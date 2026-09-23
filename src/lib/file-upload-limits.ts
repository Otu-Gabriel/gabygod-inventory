export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_IMPORT_EXTENSIONS = [".csv", ".xlsx", ".xls"];

type ValidationResult =
  | { ok: true }
  | { ok: false; error: string };

function sniffImageMime(buffer: Uint8Array): string | null {
  if (buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
    return "image/gif";
  }

  const riff = String.fromCharCode(buffer[0], buffer[1], buffer[2], buffer[3]);
  const webp = String.fromCharCode(buffer[8], buffer[9], buffer[10], buffer[11]);
  if (riff === "RIFF" && webp === "WEBP") {
    return "image/webp";
  }

  return null;
}

export function validateImageUpload(file: File): ValidationResult {
  if (file.size <= 0) {
    return { ok: false, error: "Empty file" };
  }

  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      ok: false,
      error: `Image must be ${MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024)}MB or smaller`,
    };
  }

  const name = file.name.toLowerCase();
  if (!/\.(jpe?g|png|webp|gif)$/i.test(name)) {
    return { ok: false, error: "Invalid image file extension" };
  }

  return { ok: true };
}

export function validateImageBuffer(buffer: Uint8Array): ValidationResult & {
  mime?: string;
} {
  if (buffer.length <= 0) {
    return { ok: false, error: "Empty file" };
  }

  if (buffer.length > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      ok: false,
      error: `Image must be ${MAX_IMAGE_UPLOAD_BYTES / (1024 * 1024)}MB or smaller`,
    };
  }

  const mime = sniffImageMime(buffer);
  if (!mime || !ALLOWED_IMAGE_TYPES.has(mime)) {
    return {
      ok: false,
      error: "Only JPEG, PNG, WebP, and GIF images are allowed",
    };
  }

  return { ok: true, mime };
}

export function validateImportFile(file: File): ValidationResult {
  if (file.size <= 0) {
    return { ok: false, error: "Empty file" };
  }

  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return {
      ok: false,
      error: `Import file must be ${MAX_IMPORT_FILE_BYTES / (1024 * 1024)}MB or smaller`,
    };
  }

  const lower = file.name.toLowerCase();
  if (!ALLOWED_IMPORT_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return {
      ok: false,
      error: "Only CSV and Excel (.xlsx, .xls) files are allowed",
    };
  }

  return { ok: true };
}

export function validateImportRowCount(rowCount: number): ValidationResult {
  if (rowCount > MAX_IMPORT_ROWS) {
    return {
      ok: false,
      error: `Import file exceeds the maximum of ${MAX_IMPORT_ROWS.toLocaleString()} rows`,
    };
  }

  return { ok: true };
}
