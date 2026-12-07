import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { env } from "../config/env";

export const ALLOWED_MIME_TYPES: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
};

export const uploadRoot = path.resolve(env.uploadDir);
fs.mkdirSync(uploadRoot, { recursive: true });

/**
 * Files are stored under random names (never the client's filename) outside the web root and
 * are only served through the authorized download endpoint.
 */
export const documentUpload = multer({
  storage: multer.diskStorage({
    destination: uploadRoot,
    filename: (_req, file, cb) => cb(null, `${randomBytes(16).toString("hex")}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const allowedExt = ALLOWED_MIME_TYPES[file.mimetype];
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedExt || !allowedExt.includes(ext)) {
      cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "Only PDF, JPG, PNG and WEBP files are allowed"));
      return;
    }
    cb(null, true);
  },
});

/**
 * Multer/busboy hand us the multipart filename decoded as latin1, so UTF-8 names come out garbled
 * (e.g. macOS "Screenshot … 12.06.51 PM.png" uses a narrow no-break space). Re-decode as UTF-8,
 * and leave the name alone when it already holds non-latin1 characters or isn't valid UTF-8.
 */
export function decodeUploadName(name: string): string {
  if (/[^\u0000-ÿ]/.test(name)) return name;
  const decoded = Buffer.from(name, "latin1").toString("utf8");
  return decoded.includes("�") ? name : decoded;
}

const MAGIC: Array<{ mime: string; bytes: number[] }> = [
  { mime: "application/pdf", bytes: [0x25, 0x50, 0x44, 0x46] },
  { mime: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "image/webp", bytes: [0x52, 0x49, 0x46, 0x46] },
];

/** Checks the file's real signature so a renamed executable can't pass as a PDF. */
export function matchesSignature(filePath: string, mime: string): boolean {
  const expected = MAGIC.find((m) => m.mime === mime);
  if (!expected) return false;
  const fd = fs.openSync(filePath, "r");
  try {
    const buf = Buffer.alloc(expected.bytes.length);
    fs.readSync(fd, buf, 0, buf.length, 0);
    return expected.bytes.every((b, i) => buf[i] === b);
  } finally {
    fs.closeSync(fd);
  }
}
