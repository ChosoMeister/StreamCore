import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { getConfig } from "@/lib/config";
import { privateJson, requireAdmin, requireCsrf } from "@/lib/http";

const ALLOWED_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export async function POST(request: Request) {
  const csrfError = requireCsrf(request);
  if (csrfError) return csrfError;
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) {
    return privateJson({ error: "Image file is required" }, 400);
  }
  const ext = ALLOWED_TYPES[file.type];
  if (!ext) {
    return privateJson({ error: "Unsupported image type (allowed: PNG, JPEG, WebP)" }, 400);
  }
  if (file.size > 5 * 1024 * 1024) {
    return privateJson({ error: "Image too large (max 5MB)" }, 400);
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const isPng = ext === "png" && buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpg = ext === "jpg" && buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isWebp = ext === "webp" && buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  if (!isPng && !isJpg && !isWebp) {
    return privateJson({ error: "Invalid image file signature" }, 400);
  }

  const config = getConfig();
  await fs.mkdir(config.BRAND_ASSETS_ROOT, { recursive: true });
  const key = `${crypto.randomUUID()}.${ext}`;
  const dest = path.join(config.BRAND_ASSETS_ROOT, key);
  await fs.writeFile(dest, buf);

  return privateJson({ key }, 201);
}
