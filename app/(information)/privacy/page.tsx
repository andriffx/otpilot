import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Kebijakan Privasi OTPilot",
  description: "Cara OTPilot mengakses, menggunakan, menyimpan, dan menghapus data kotak masuk yang terhubung.",
};

export default function PrivacyPage() {
  return <>
    <h1>Kebijakan Privasi OTPilot</h1>
    <p>OTPilot dikelola sendiri untuk penggunaan pribadi. Kebijakan ini menjelaskan data yang diproses saat pengelola menghubungkan akun email ke OTPilot.</p>

    <section className="grid gap-2">
      <h2>Data yang diakses dan digunakan</h2>
      <p>Saat akun Gmail dihubungkan, OTPilot meminta izin baca <code>gmail.readonly</code> melalui Google OAuth. OTPilot membaca alamat Gmail untuk memeriksa identitas kotak masuk. Untuk mencari kode verifikasi, OTPilot menelusuri pesan terbaru dari pengirim yang sesuai dengan aturan, lalu memproses subjek, pengirim, waktu terima, dan isi pesan kandidat. OTPilot menggunakan akses Gmail untuk menemukan kode dan menampilkannya kepada administrator yang sudah masuk.</p>
    </section>

    <section className="grid gap-2">
      <h2>Penyimpanan dan masa retensi</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>Token OAuth disimpan dalam bentuk terenkripsi di database instalasi selama akun terhubung.</li>
        <li>Kode verifikasi disimpan sementara di Redis hingga lima menit sejak pesan diterima, atau lebih singkat sesuai pengaturan retensi. Isi lengkap pesan hanya diproses sementara saat sinkronisasi.</li>
        <li>Metadata pesan yang cocok, seperti pengirim, subjek, dan waktu terima, disimpan untuk pencarian dan pencatatan pesan. Worker membersihkan metadata pesan yang berumur lebih dari 24 jam. Log operasional dapat memuat alamat akun dan waktu aktivitas, sesuai retensi log instalasi.</li>
      </ul>
    </section>

    <section className="grid gap-2">
      <h2>Pembagian data dan akses administrator</h2>
      <p>OTPilot memproses data pada infrastruktur instalasi yang dipilih pengelola, termasuk web, worker, database, dan Redis. Akses ke ruang kerja dibatasi pada administrator. Pemakaian dan pembagian data dari Google API dibatasi pada fungsi yang dijelaskan di halaman ini, sesuai ketentuan Limited Use Google.</p>
      <p><a className="underline underline-offset-4" href="https://developers.google.com/terms/api-services-user-data-policy">Kebijakan Data Pengguna Google API</a></p>
    </section>

    <section className="grid gap-2">
      <h2>Mencabut izin dan menghapus data</h2>
      <p>Untuk menghentikan sinkronisasi dan menghapus token yang tersimpan, pilih <strong>Disconnect</strong> di OTPilot. Untuk menghapus akun serta metadata pesan terkait dari database aplikasi, gunakan <strong>Edit → Remove</strong>. Log aktivitas mengikuti masa retensi yang dikonfigurasi dan cadangan database mengikuti jadwal penghapusan cadangan pengelola.</p>
      <p>Izin akses Google dapat dicabut melalui <a className="underline underline-offset-4" href="https://myaccount.google.com/connections">Koneksi pihak ketiga di Akun Google</a>. Untuk pertanyaan atau permintaan penghapusan tambahan, hubungi pengelola melalui alamat dukungan yang ditampilkan pada layar persetujuan Google.</p>
    </section>
  </>;
}
