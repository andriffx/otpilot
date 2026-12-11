import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tentang OTPilot",
  description: "Informasi tentang ruang kerja pribadi untuk memantau kotak masuk dan menemukan kode verifikasi.",
};

export default function AboutPage() {
  return <>
    <h1>Tentang OTPilot</h1>
    <p>OTPilot adalah aplikasi yang dikelola sendiri untuk penggunaan pribadi. Aplikasi membantu pengelola menemukan kode verifikasi terbaru dari kotak masuk miliknya dalam satu ruang kerja yang dilindungi login administrator.</p>
    <section className="grid gap-2">
      <h2>Cara koneksi Gmail bekerja</h2>
      <p>Pemilik akun menghubungkan Gmail dengan memberi izin baca melalui Google OAuth. OTPilot mencari pesan terbaru dari pengirim yang sudah ditentukan, lalu menampilkan kode yang cocok dengan aturan di halaman OTP Lookup.</p>
    </section>
  </>;
}
