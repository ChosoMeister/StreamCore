import { z } from "zod";

const configSchema = z
  .object({
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    APP_ORIGIN: z.string().url("APP_ORIGIN must be a valid URL"),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    MEDIA_ROOT: z.string().min(1, "MEDIA_ROOT is required"),
    BRAND_ASSETS_ROOT: z.string().min(1, "BRAND_ASSETS_ROOT is required"),
    SMS_PROVIDER: z.enum(["kavenegar", "fake"]).default("kavenegar"),
    KAVENEGAR_API_KEY: z.string().optional().default(""),
    KAVENEGAR_TEMPLATE: z.string().optional().default(""),
    KAVENEGAR_SENDER_NUMBER: z.string().optional().default(""),
    SMS_DAILY_BUDGET: z.coerce.number().int().positive().default(1000),
    OTP_HMAC_SECRET: z.string().min(16, "OTP_HMAC_SECRET must be at least 16 chars"),
    OTP_HMAC_SECRET_PREV: z.string().min(16).optional(),
    SESSION_SECRET: z.string().min(16, "SESSION_SECRET must be at least 16 chars"),
    REPORT_TIMEZONE: z.string().min(1).default("Asia/Tehran"),
    DB_POOL_MAX: z.coerce.number().int().min(5).max(200).default(30),
  })
  .superRefine((val, ctx) => {
    if (val.NODE_ENV === "production" && val.SMS_PROVIDER === "fake") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["SMS_PROVIDER"],
        message: "SMS_PROVIDER=fake is forbidden in production",
      });
    }
    if (val.SMS_PROVIDER === "kavenegar") {
      if (!val.KAVENEGAR_API_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["KAVENEGAR_API_KEY"],
          message: "KAVENEGAR_API_KEY is required when SMS_PROVIDER=kavenegar",
        });
      }
      if (!val.KAVENEGAR_TEMPLATE && !val.KAVENEGAR_SENDER_NUMBER) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["KAVENEGAR_TEMPLATE"],
          message: "KAVENEGAR_TEMPLATE or KAVENEGAR_SENDER_NUMBER is required when SMS_PROVIDER=kavenegar",
        });
      }
    }
  });

export type AppConfig = z.infer<typeof configSchema>;

let cachedConfig: AppConfig | null = null;

export function getConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (cachedConfig && env === process.env) {
    return cachedConfig;
  }
  const parsed = configSchema.parse(env);
  if (env === process.env) {
    cachedConfig = parsed;
  }
  return parsed;
}

export function resetConfigCache(): void {
  cachedConfig = null;
}
