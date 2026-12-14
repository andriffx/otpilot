import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "../_components/brand";

export default function InformationLayout({ children }: { children: ReactNode }) {
  return <main lang="id" className="mx-auto max-w-3xl px-4 py-8 sm:px-8 sm:py-14">
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <Link href="/about"><Brand /></Link>
      <nav aria-label="Informasi OTPilot" className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-accent-foreground">
        <Link href="/privacy" className="underline underline-offset-4">Kebijakan Privasi</Link>
        <Link href="/terms" className="underline underline-offset-4">Ketentuan Layanan</Link>
      </nav>
    </header>
    <Link href="/" className="button outline mb-4"><ArrowLeft aria-hidden size={16} />Kembali ke halaman login</Link>
    <article className="panel grid gap-6 px-5 py-7 leading-relaxed sm:px-9 sm:py-9">{children}</article>
  </main>;
}
