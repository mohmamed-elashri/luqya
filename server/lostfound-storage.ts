import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function uploadsDir() {
  return path.resolve(process.env.UPLOADS_DIR || "./data/uploads");
}

// Saves the image on local disk (served at /uploads/<file>).
export async function saveReportImage(ownerId: number, dataUrl: string) {
  const match =
    /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match || !ALLOWED_IMAGE_TYPES.has(match[1]))
    throw new Error("صيغة الصورة غير مدعومة");
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES)
    throw new Error("حجم الصورة يجب ألا يتجاوز 2 ميجابايت");
  const head = bytes.subarray(0, 12);
  const isPng = head.subarray(0, 4).toString("hex") === "89504e47";
  const isJpeg = head.subarray(0, 3).toString("hex") === "ffd8ff";
  const isWebp =
    head.subarray(0, 4).toString("ascii") === "RIFF" &&
    head.subarray(8, 12).toString("ascii") === "WEBP";
  const typeOk =
    (match[1] === "image/png" && isPng) ||
    (match[1] === "image/jpeg" && isJpeg) ||
    (match[1] === "image/webp" && isWebp);
  if (!typeOk) throw new Error("الملف ليس صورة صالحة");
  const extension = match[1] === "image/jpeg" ? "jpg" : match[1].split("/")[1];
  const name = `${ownerId}-${randomUUID()}.${extension}`;
  await fs.mkdir(uploadsDir(), { recursive: true });
  await fs.writeFile(path.join(uploadsDir(), name), bytes);
  return `/uploads/${name}`;
}
