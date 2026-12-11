# OTPilot

OTPilot adalah ruang kerja privat untuk menemukan pesan verifikasi terbaru dari kotak masuk yang kamu kelola. Admin punya akses ke dasbor. Pengguna view-only bisa mencari kode dari kotak masuk yang diizinkan admin.

## Demo lokal

Gunakan Node.js 24 dan jalankan perintah berikut.

    npm ci
    npm run dev

Buka http://localhost:3000. Jika mode live belum dikonfigurasi, aplikasi menggunakan contoh akun dan aktivitas kotak masuk. Perubahan di demo berlaku selama halaman masih terbuka. Untuk mencoba alur menunggu kode baru, pilih akun demo yang terhubung, klik **Wait for new OTP**, lalu klik **Refresh** untuk menyimulasikan pesan baru.

## Deployment mode live

Jalankan perintah berikut dari folder OTPilot.

    npm ci
    npm run setup
    docker compose up -d --build

Saat menjalankan `npm run setup` untuk instalasi awal dari repo, ketik kata sandi admin dua kali. Gunakan minimal 8 karakter dengan panjang maksimal 72 byte. Ketikan disembunyikan di terminal. Skrip menyimpan hash bcrypt di `.env`, mengisi konfigurasi database dan Redis yang masih kosong, serta membuat kunci enkripsi jika belum ada.

Buka http://localhost:3000 dan login dengan nama pengguna `admin` serta kata sandi yang kamu masukkan tadi. Jika `OTPILOT_ADMIN_USER` atau `OTPILOT_URL` sudah diatur di `.env`, gunakan nilai tersebut. Periksa status layanan dengan perintah berikut.

    docker compose ps
    curl --fail http://localhost:3000/api/health

`.env` berisi rahasia aplikasi. Simpan secara privat. Untuk autentikasi tambahan, isi `OTPILOT_TOTP_SECRET` dengan secret base32, lalu tambahkan ke aplikasi autentikator sebagai TOTP enam digit dengan interval 30 detik.

Untuk deployment di luar localhost, atur `OTPILOT_URL` sesuai origin di browser dan gunakan reverse proxy HTTPS di jaringan privat. Teruskan permintaan ke `127.0.0.1:3000`, pertahankan header `Host`, nonaktifkan buffering untuk `/api/events`, batasi ukuran isi permintaan, dan nonaktifkan pencatatan query string pada callback OAuth. Compose hanya membuka port layanan web pada alamat loopback host. Port PostgreSQL dan Redis tidak dipublikasikan.

Layanan migrasi menjalankan migrasi SQL sebelum aplikasi dan worker dimulai. Persistensi Redis dinonaktifkan. Cadangkan volume PostgreSQL atau gunakan `pg_dump`, lalu enkripsi hasil cadangannya. Simpan cadangan `OTPILOT_KEY` secara terpisah dan uji pemulihan dari cadangan.

### MySQL dan Redis eksternal

Gunakan `compose.external.yaml` untuk menjalankan web, worker, dan migrasi dengan MySQL 8 serta Redis 6.2 atau lebih baru milikmu. Siapkan satu database MySQL khusus OTPilot dan pastikan host MySQL serta Redis bisa dijangkau dari kontainer.

Salin konfigurasi ke `.env.external`, pertahankan `OTPILOT_ADMIN_HASH` dan `OTPILOT_KEY`, lalu isi koneksi berikut sesuai server kamu.

```dotenv
OTPILOT_IMAGE=ghcr.io/owner/otpilot
OTPILOT_IMAGE_TAG=latest
DATABASE_URL='mysql://otpilot:KATA_SANDI@mysql.internal:3306/otpilot'
REDIS_URL='redis://otpilot:KATA_SANDI@redis.internal:6379/0'
OTPILOT_REDIS_PREFIX=otpilot-pribadi
```

Gunakan URL encoding jika nama pengguna atau kata sandi mengandung karakter khusus seperti `@`, `:` atau `/`. Pada Redis bersama, beri OTPilot awalan unik dan akun Redis dengan ACL yang membatasi akses ke awalan tersebut, misalnya `~otpilot-pribadi:*`. Untuk Redis dengan TLS, pakai `rediss://`. Untuk MySQL dengan sertifikat tepercaya, tambahkan `?ssl=%7B%22rejectUnauthorized%22%3Atrue%2C%22verifyIdentity%22%3Atrue%7D` ke `DATABASE_URL`.

Workflow [Publish container images](.github/workflows/publish-images.yml) menerbitkan `<repo>-web` dan `<repo>-worker` ke GitHub Container Registry setiap kali ada push ke `main`. Kedua image mendukung `linux/amd64` dan `linux/arm64`. Isi `OTPILOT_IMAGE` dengan `ghcr.io/<owner>/<repo>` dalam huruf kecil. Untuk memasang satu versi yang sama pada semua layanan, isi `OTPILOT_IMAGE_TAG` dengan `sha-<SHA commit lengkap>` setelah kedua image versi itu selesai diterbitkan.

Jika package privat, login ke `ghcr.io` pada host deployment dengan akun yang punya izin membaca package dan token `read:packages`. [Panduan GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

Untuk instalasi baru atau pembaruan, tarik image lalu jalankan mode eksternal dari folder proyek. Layanan `migrate` memakai image worker untuk menyiapkan skema pada database MySQL yang telah kamu buat.

```bash
docker compose -p otpilot-external --env-file .env.external -f compose.external.yaml pull
docker compose -p otpilot-external --env-file .env.external -f compose.external.yaml up -d
```

#### Deploy lewat Dockhand

Pilih `compose.external.yaml` sebagai Compose path jika membuat stack **From Git**, atau tempel isi file itu ke editor Compose. Di tab **Environment**, masukkan `OTPILOT_IMAGE`, `OTPILOT_URL`, `OTPILOT_ADMIN_HASH`, `OTPILOT_KEY`, `DATABASE_URL`, dan `REDIS_URL`. Tambahkan variabel Gmail, Microsoft, atau IMAP sesuai provider yang dipakai. Tandai variabel rahasia dengan ikon kunci. Isi hash bcrypt apa adanya di editor nilai, termasuk karakter `$`.

Compose eksternal meneruskan variabel dari Dockhand langsung ke setiap layanan. Deploy dari terminal tetap memakai `--env-file .env.external` seperti pada contoh di atas. [Panduan environment Dockhand](https://dockhand.pro/manual/#environment-variables)

Jika reverse proxy HTTPS berada di mesin lain, isi `OTPILOT_BIND_IP` dengan IP privat VM OTPilot dan `OTPILOT_PORT` dengan port upstream, misalnya `3100`. Arahkan proxy ke IP dan port tersebut, lalu isi `OTPILOT_URL` dengan alamat HTTPS yang dibuka di browser. Secara default, port hanya terikat ke `127.0.0.1`.

#### Pindah dari PostgreSQL bawaan ke MySQL

Siapkan `.env.external` seperti di atas. Gunakan `OTPILOT_KEY` dari instalasi lama agar OTPilot dapat membuka kembali kredensial Gmail yang telah dienkripsi. Pastikan database tujuan belum berisi data OTPilot.

1. Tarik image eksternal dan jalankan migrasi skema MySQL.

   ```bash
   docker compose -p otpilot-external --env-file .env.external -f compose.external.yaml pull
   docker compose -p otpilot-external --env-file .env.external -f compose.external.yaml run --rm migrate
   ```

2. Hentikan web dan worker bawaan untuk mengambil snapshot yang konsisten. Biarkan PostgreSQL lama berjalan selama ekspor, lalu alirkan hasilnya langsung ke importir MySQL.

   ```bash
   docker compose stop web worker
   docker compose exec -T postgres psql -X -qAt -v ON_ERROR_STOP=1 -U otpilot -d otpilot \
     < db/export-postgres.sql | \
     docker compose -p otpilot-external --env-file .env.external -f compose.external.yaml \
     run --rm -T --no-deps migrate node lib/import-postgres.ts
   ```

3. Setelah impor berhasil, nyalakan stack eksternal dan login kembali. Akun, kredensial terenkripsi, aturan, pengaturan, grup, dan riwayat PostgreSQL ikut dipindahkan. Sesi login dan kode OTP sementara berada di Redis lama. Data PostgreSQL sumber tetap tersedia untuk pemulihan.

   ```bash
   docker compose -p otpilot-external --env-file .env.external -f compose.external.yaml up -d
   ```

## Password admin dan pengguna view-only

- Buka **Settings → Change admin password**, lalu isi password lama dan password baru. Password baru disimpan dalam bentuk hash di database dan tetap berlaku setelah redeploy selama database yang sama digunakan. Setelah diganti, semua sesi admin perlu login ulang. `OTPILOT_ADMIN_HASH` dipakai untuk login awal.
- Buka **Settings → View-only users**. Isi username dan password pengguna (minimal 8 karakter), centang email yang boleh diakses, lalu konfirmasi dengan password admin dan klik **Add user**.
- Pengguna login di alamat OTPilot yang sama. Di halaman **OTP Lookup**, masukkan alamat email yang diizinkan dan klik **Look up code**. Kode aktif terbaru tampil di bawah kolom pencarian.
- Untuk mencabut akses, klik **Revoke** di samping username dan konfirmasi dengan password admin.

## Menghubungkan kotak masuk

Tambahkan alamat email dan penyedia melalui **Email Accounts**, lalu hubungkan akun. Kamu perlu mengonfirmasi kata sandi administrator saat menghubungkan, memutus koneksi, atau menghapus akun.

| Penyedia | Konfigurasi yang diperlukan |
| --- | --- |
| Gmail | Gunakan satu klien OAuth web untuk semua akun Gmail. Ikuti [tutorial konfigurasi Gmail](#konfigurasi-gmail-untuk-beberapa-akun). |
| Outlook / Hotmail | Daftarkan aplikasi web Microsoft Entra untuk tipe akun yang digunakan. Isi `MICROSOFT_CLIENT_ID` dan `MICROSOFT_CLIENT_SECRET`. Daftarkan URI pengalihan yang sama. Siapkan izin delegasi `Mail.Read` dan `User.Read`, lalu izinkan akses offline. |
| Yahoo Mail | Buat kata sandi aplikasi di Yahoo dan masukkan saat menghubungkan akun. OTPilot membuka kotak masuk melalui IMAP dengan TLS. |
| Custom IMAP | Isi `OTPILOT_IMAP_HOSTS` dengan daftar nama host yang diizinkan, dipisahkan koma. Masukkan nama host dan kata sandi aplikasi saat menghubungkan akun. Koneksi menggunakan TLS pada port 993. |
| Proton Mail | Tambahkan akun dan pilih **Open inbox** untuk membuka webmail resmi Proton. Akses kotak masuk dilakukan secara manual. |

### Konfigurasi Gmail untuk beberapa akun

**Satu proyek Google Cloud, satu Gmail API, dan satu klien OAuth cukup untuk semua akun Gmail.** Misalnya, untuk lima akun Gmail, simpan satu `GOOGLE_CLIENT_ID` dan satu `GOOGLE_CLIENT_SECRET` di OTPilot. Kelima akun memberikan izin akses masing-masing saat dihubungkan.

#### 1. Siapkan proyek Google Cloud

1. Buat atau pilih proyek di **Google Cloud Console**, lalu aktifkan **Gmail API** di **APIs & Services → Library**.
2. Buka **Google Auth Platform** dan lengkapi **Branding**. Pilih **External** di **Audience** jika akan menghubungkan akun Gmail pribadi.

   Di **Branding → App logo**, unggah [logo OTPilot (PNG 120 × 120)](public/otpilot-logo.png). Untuk aplikasi External yang sudah dipublikasikan, Google memerlukan verifikasi agar logo tampil di layar persetujuan. [Panduan branding Google](https://support.google.com/cloud/answer/15549049)

   Untuk tautan **App Domain**, gunakan halaman OTPilot yang bisa dibuka tanpa login pada domain HTTPS instalasimu.

   | Kolom di Google Auth Platform | URL pada domain OTPilot |
   | --- | --- |
   | Application home page | `https://otpilot.example.com/about` |
   | Application privacy policy link | `https://otpilot.example.com/privacy` |
   | Application terms of service link | `https://otpilot.example.com/terms` |

3. Jika aplikasi berstatus **Testing**, tambahkan semua alamat Gmail yang akan dipakai ke **Audience → Test users**. Untuk contoh lima akun, tambahkan kelima alamat ke daftar **Test users** pada proyek yang sama.
4. Di **Data Access**, tambahkan scope `https://www.googleapis.com/auth/gmail.readonly`.
5. Di **Clients**, pilih **Create client → Web application**. Masukkan URI callback di **Authorized redirect URIs**. Gunakan nilai `OTPILOT_URL` yang ditambah `/api/oauth`.

   | `OTPILOT_URL` | URI callback Gmail |
   | --- | --- |
   | `http://localhost:3000` | `http://localhost:3000/api/oauth` |
   | `http://localhost:3100` | `http://localhost:3100/api/oauth` |
   | `https://otpilot.example.com` | `https://otpilot.example.com/api/oauth` |

   Daftarkan URI yang sesuai dengan alamat yang dipakai untuk membuka OTPilot. Skema, hostname, port, dan path harus sama. [Panduan Google Auth Platform](https://support.google.com/cloud/answer/15544987?hl=en)

#### 2. Simpan konfigurasi klien OAuth di OTPilot

Salin **Client ID** dan **Client Secret** dari klien OAuth yang baru dibuat ke file `.env` yang dipakai oleh Docker Compose.

```dotenv
GOOGLE_CLIENT_ID=isi_dengan_client_id
GOOGLE_CLIENT_SECRET=isi_dengan_client_secret
```

Terapkan konfigurasi dari folder proyek.

```bash
docker compose up -d web worker
```

Jika stack dijalankan dengan nama proyek atau file env khusus, pakai lagi opsi `--project-name` dan `--env-file` yang sama saat menjalankan perintah tersebut.

#### 3. Tambahkan dan beri izin untuk setiap akun Gmail

1. Buka **Email Accounts → Add account**. Isi alamat Gmail, nama tampilan, lalu pilih **Gmail**.
2. Klik **Connect** pada akun yang baru ditambahkan, konfirmasi kata sandi admin OTPilot, lalu klik **Connect mailbox**.
3. Di halaman Google, pilih alamat Gmail yang sama dengan akun yang tadi ditambahkan dan setujui akses baca. Setelah kembali ke OTPilot, periksa apakah status akun sudah **Connected**.
4. Ulangi tiga langkah ini untuk alamat Gmail lainnya. Gunakan proyek Google Cloud dan klien OAuth yang sama. [Panduan OAuth Gmail](https://developers.google.com/workspace/gmail/api/auth/web-server)

### Uji pencarian kode OTP

1. Buka **OTP Rules → New rule**. Buat satu aturan per layanan. Isi alamat atau domain pengirim, kata kunci subjek, serta format dan panjang kode. Gunakan **Test rule** dengan pesan simulasi sebelum menyimpan.
2. Picu pengiriman kode verifikasi baru dari layanan tersebut ke alamat email yang terhubung.
3. Buka **OTP Lookup**, pilih akun, lalu klik **Refresh** untuk menjadwalkan sinkronisasi. Jika ingin menunggu kode berikutnya, klik **Wait for new OTP** sebelum memicu pengiriman.

Worker memeriksa pesan dalam rentang waktu terbaru dan mengabaikan duplikat. Kecocokan alamat pengirim digunakan sebagai filter. Autentikasi pengirim oleh penyedia email dan masa berlaku kode tetap bergantung pada pesan asli.

#### Contoh aturan Starlink

Buat aturan bernama **Starlink OTP** dengan **Service name** `Starlink`, **Code format** `Numeric`, dan **Code length** `6`. Salin alamat pengirim dari kolom **From** pada pesan asli ke **Trusted sender**. Isi **Subject keywords** dengan frasa yang muncul di subjek pesan OTP yang sebenarnya, misalnya `verification code` jika frasa tersebut ada di subjek.

Untuk mencoba **Test rule**, masukkan subjek sebenarnya di baris pertama kolom **Simulated message**, lalu gunakan kode sintetis di baris sendiri. Tambahkan kalimat `Use the 6-digit code above to verify your identity.` di bawah kode. OTPilot menampilkan kode yang cocok melalui **OTP Lookup**, dengan retensi sesuai aturan dan batas aplikasi.

## Pemeriksaan

Jalankan `npm test`, `npm run lint`, `npx tsc --noEmit`, dan `npm run build`. Pengujian dengan kotak masuk sungguhan memerlukan kredensial akun yang sah, persetujuan penyedia, serta layanan PostgreSQL dan Redis yang berjalan. Lihat kriteria penerimaan dan tahapan pengembangan di [PRD.md](PRD.md).
