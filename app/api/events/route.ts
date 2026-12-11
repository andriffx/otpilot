import { connection } from "next/server";
import { cookies } from "next/headers";
import { authorized, json, noStore, sessionCookie } from "../../../lib/security";
import { cache, isDemo } from "../../../lib/store";
import { redisKey } from "../../../lib/storage-config";

export async function GET(request: Request) {
  await connection();
  const session = (await cookies()).get(sessionCookie)?.value;
  if (isDemo() || !await authorized(session)) return json({ error: "Sign in to continue." }, 401);
  let timer: ReturnType<typeof setTimeout>;
  let closed = false;
  let revision: string | null | undefined;
  let online: number | undefined;
  const encoder = new TextEncoder();
  function stop() {
    closed = true;
    clearTimeout(timer);
    request.signal.removeEventListener("abort", stop);
  }
  const stream = new ReadableStream({
    start(controller) {
      request.signal.addEventListener("abort", stop, { once: true });
      async function poll() {
        if (closed) return;
        try {
          const redis = await cache();
          if (!await authorized(session)) {
            if (!closed) { controller.enqueue(encoder.encode("event: signedout\ndata: {}\n\n")); controller.close(); stop(); }
            return;
          }
          const [value, worker] = await Promise.all([redis.get(redisKey("dashboard:revision")), redis.exists(redisKey("worker:heartbeat"))]);
          const update = value !== revision || worker !== online;
          revision = value;
          online = worker;
          if (!closed) controller.enqueue(encoder.encode(update ? "event: update\ndata: {}\n\n" : ": heartbeat\n\n"));
        } catch {
          if (!closed) controller.enqueue(encoder.encode(": retry\n\n"));
        }
        if (!closed) timer = setTimeout(poll, 1500);
      }
      void poll();
    },
    cancel: stop,
  });
  return new Response(stream, { headers: { ...noStore, "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" } });
}
