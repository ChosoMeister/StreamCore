import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { buildXAccelRedirectPath } from "@/modules/playback/xaccel";
import { setupTestEnv, resetTestDatabase } from "./helpers/test-env";
import { closeDb } from "@/db";

describe("Increment 2: Protected MP4 X-Accel-Redirect", () => {
  beforeEach(async () => {
    setupTestEnv();
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("encodes Persian UTF-8 path segments once and rejects unsafe paths", () => {
    const valid = buildXAccelRedirectPath("courses/sales/01-مقدمات/01-معرفی.mp4");
    expect(valid).toBe(
      "/_private_media/courses/sales/" +
        encodeURIComponent("01-مقدمات") +
        "/" +
        encodeURIComponent("01-معرفی.mp4")
    );

    expect(buildXAccelRedirectPath("../etc/passwd")).toBeNull();
    expect(buildXAccelRedirectPath("/leading/slash.mp4")).toBeNull();
    expect(buildXAccelRedirectPath("courses\\windows\\path.mp4")).toBeNull();
    expect(buildXAccelRedirectPath("courses/bad\x00file.mp4")).toBeNull();
    expect(buildXAccelRedirectPath("")).toBeNull();
  });
});
