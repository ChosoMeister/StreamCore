import { privateJson } from "@/lib/http";
import { generatePowChallenge } from "@/modules/auth/human-verify";

export async function GET() {
  return privateJson(generatePowChallenge(), 200);
}
