import { connection } from "next/server";
import { health, isDemo } from "../../../lib/store";
import { json } from "../../../lib/security";

export async function GET() {
  await connection();
  if (isDemo()) return json({ status: "ok" });
  try {
    await health();
    return json({ status: "ok" });
  } catch {
    return json({ status: "unavailable" }, 503);
  }
}
