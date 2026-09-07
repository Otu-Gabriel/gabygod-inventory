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

  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return {
      ok: false,
      error: "Only JPEG, PNG, WebP, and GIF images are allowed",
    };
  }

  const name = file.name.toLowerCase();
  if (!/\.(jpe?g|png|webp|gif)$/i.test(name)) {
    return { ok: false, error: "Invalid image file extension" };
  }

  return { ok: true };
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
