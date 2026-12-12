import { LoaderCircle } from "lucide-react";

export function LookupProgress({ elapsed, duration, waiting = false }: { elapsed: number; duration: number; waiting?: boolean }) {
  return <div className="rounded-xl border border-border bg-accent px-4 py-3">
    <div className="flex items-center justify-between gap-3 text-sm font-medium">
      <span className="flex items-center gap-2" role="status"><LoaderCircle aria-hidden size={16} className="motion-safe:animate-spin" />
        {waiting ? "Waiting for a new OTP…" : "Checking the inbox…"}
      </span>
      <span className="shrink-0 tabular-nums">{elapsed} / {duration} s</span>
    </div>
    <progress className="mt-2 block h-1.5 w-full accent-[var(--accent)]" value={elapsed} max={duration} aria-label={waiting ? "Waiting for a new OTP" : "Inbox check progress"} />
  </div>;
}
