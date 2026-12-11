import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Ketentuan Layanan OTPilot",
  description: "Ketentuan penggunaan OTPilot sebagai ruang kerja pribadi.",
};

export default function TermsPage() {
  return <>
    <h1>Ketentuan Layanan OTPilot</h1>
    <p>OTPilot adalah aplikasi yang dikelola sendiri untuk penggunaan pribadi. Gunakan aplikasi hanya untuk akun email milikmu atau akun yang secara sah boleh kamu kelola.</p>

    <section className="grid gap-2">
      <h2>Akses akun dan kode verifikasi</h2>
      <p>Kamu bertanggung jawab menjaga akses administrator, kredensial instalasi, dan kerahasiaan kode yang ditampilkan. Gunakan kode hanya untuk verifikasi yang kamu minta dan hindari membagikannya kepada orang lain.</p>
    </section>

    <section className="grid gap-2">
      <h2>Ketersediaan layanan</h2>
      <p>Sinkronisasi bergantung pada koneksi jaringan, konfigurasi instalasi, dan layanan penyedia email. Kode mengikuti masa berlaku dari layanan penerbitnya. Jika sebuah kode tidak muncul atau sudah kedaluwarsa, periksa kotak masuk asli atau minta kode baru melalui layanan tersebut.</p>
    </section>

    <section className="grid gap-2">
      <h2>Penghentian penggunaan</h2>
      <p>Kamu dapat memutus koneksi akun dan berhenti menggunakan OTPilot kapan saja. Cara pencabutan izin, penghapusan data, dan menghubungi pengelola dijelaskan di <Link className="underline underline-offset-4" href="/privacy">Kebijakan Privasi OTPilot</Link>.</p>
    </section>
  </>;
}
