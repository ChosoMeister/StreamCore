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

  const config = getConfig();
  await fs.mkdir(config.BRAND_ASSETS_ROOT, { recursive: true });
  const key = `${crypto.randomUUID()}.${ext}`;
  const dest = path.join(config.BRAND_ASSETS_ROOT, key);
  const buf = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(dest, buf);

  return privateJson({ key }, 201);
}
