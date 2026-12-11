# Product Requirements Document (PRD)
## OTPilot — Unified Email OTP Manager

| Property | Description |
|---|---|
| Product Name | OTPilot |
| Version | 1.0.0 |
| Document Status | Draft |
| Product Type | Self-hosted Web Application |
| Platform | Desktop & Mobile Web |
| Architecture | Modular Monolith |
| Deployment | Docker Compose |
| License | Private / Internal Use |

## 1. Product Overview

OTPilot adalah aplikasi berbasis web untuk mengelola dan mengakses kode One-Time Password (OTP) dari berbagai akun dan provider email melalui satu dashboard terpusat.

Aplikasi memungkinkan pengguna mencari alamat email, mendapatkan kode verifikasi terbaru, melihat waktu penerimaan email, dan menyalin kode OTP tanpa perlu membuka setiap mailbox secara terpisah.

Sistem dirancang untuk penggunaan pribadi maupun operasional internal dengan mengutamakan kecepatan, keamanan, kesederhanaan, dan kemudahan pengelolaan banyak akun email yang sah untuk diakses.

### 1.1 Product Vision

One dashboard. Every inbox. Latest verification code.

### 1.2 Product Goals

- Menyediakan akses terpusat terhadap OTP dari berbagai provider email.
- Menghilangkan kebutuhan membuka banyak mailbox secara terpisah.
- Memastikan kode yang ditampilkan merupakan kode terbaru yang relevan.
- Menyediakan informasi waktu penerimaan OTP secara realtime.
- Mendukung pengelolaan banyak akun email.
- Meminimalkan biaya operasional.
- Menjaga keamanan credential dan kode autentikasi.

### 1.3 Non-Goals

- Menjadi aplikasi email client lengkap.
- Mengirim atau membalas email.
- Membuat akun email secara otomatis.
- Mengakses mailbox tanpa persetujuan pemilik akun.
- Melewati pembatasan keamanan provider.
- Menyimpan seluruh isi mailbox secara permanen.
- Melakukan login otomatis ke layanan pihak ketiga.

---

## 2. Problem Statement

Pengguna memiliki banyak akun email dari berbagai provider, seperti Gmail, Outlook, Yahoo Mail, dan Proton Mail.

Ketika membutuhkan OTP, pengguna harus membuka mailbox masing-masing, mencari email verifikasi terbaru, membaca kode, dan menyalinnya secara manual.

Permasalahan utama:

- Proses perpindahan antar akun membutuhkan waktu.
- Provider email memiliki antarmuka dan metode autentikasi berbeda.
- Risiko menggunakan kode OTP yang sudah lama.
- Sulit mengetahui waktu penerimaan kode secara cepat.
- Tidak tersedia monitoring koneksi email dalam satu dashboard.
- Pengelolaan banyak akun menjadi tidak efisien.

OTPilot menyelesaikan masalah tersebut melalui dashboard terpusat dengan integrasi email modular.

---

## 3. Target Users

### 3.1 Primary Users

- IT Administrator.
- System Administrator.
- Personal Account Manager.
- Internal Operations Team.
- Pengelola akun layanan organisasi.

### 3.2 Initial Scale

- 1 administrator.
- Sekitar 20 akun email.
- Mendukung pengembangan hingga 100 akun atau lebih, setelah pengujian kapasitas dan batas provider.
- Penggunaan melalui desktop dan perangkat mobile.

---

## 4. Email Provider Support

| Provider | Integration Method | Free Account | Sync Mode |
|---|---|---|---|
| Gmail | Gmail API + OAuth 2.0 | Supported | Automatic |
| Outlook / Hotmail | Microsoft Graph + OAuth 2.0 | Supported | Automatic |
| Yahoo Mail | IMAP + App Password | Conditional | Automatic |
| Proton Mail | Official Inbox Shortcut | Supported | Manual |
| Custom IMAP | IMAP over TLS | Provider dependent | Automatic |

### 4.1 Integration Principles

- Setiap provider memiliki adapter tersendiri.
- Gunakan API resmi atau protokol yang didukung provider.
- Gunakan permission minimum yang diperlukan.
- Jangan menyimpan password utama akun email.
- Tangani token expiration dan connection failure.
- Jangan menggunakan API tidak resmi untuk melewati pembatasan Proton Mail.

### 4.2 Proton Mail Limitation

Proton Mail Free belum memiliki jalur integrasi otomatis resmi yang sesuai dengan kebutuhan aplikasi ini.

Pada MVP, akun Proton Mail dapat:

- Ditambahkan ke daftar akun.
- Dicari melalui dashboard.
- Dikelompokkan menggunakan tags.
- Dibuka melalui shortcut menuju inbox resmi.
- Ditampilkan dengan status Manual Access.

Aplikasi tidak boleh menampilkan status Connected atau Automatic Sync untuk akun Proton Mail yang tidak memiliki koneksi resmi.

---

## 5. Product Navigation

### Main Navigation

- Overview
- OTP Lookup
- Email Accounts
- OTP Rules
- Activity Logs
- Settings

### Secondary Navigation

- Profile
- Security
- Appearance
- System Status
- Logout

---

## 6. Functional Requirements

### FR-01 — Authentication

Aplikasi wajib memiliki sistem autentikasi sebelum pengguna dapat mengakses dashboard.

Requirements:

- Login menggunakan akun administrator.
- Secure session management.
- Password hashing menggunakan Argon2id atau bcrypt.
- Login rate limiting.
- Session expiration.
- Logout.
- Dukungan autentikasi tambahan melalui TOTP atau Passkey.
- Autentikasi aplikasi harus independen dari mailbox yang dikelola.

Priority: P0

### FR-02 — Overview Dashboard

Dashboard menampilkan ringkasan kondisi sistem.

Informasi yang ditampilkan:

- Total email accounts.
- Connected accounts.
- Disconnected accounts.
- Manual access accounts.
- Recent verification messages.
- Last synchronization.
- Email worker status.
- Provider availability.

Dashboard tidak boleh menampilkan kode OTP mentah dari seluruh akun secara terbuka.

Priority: P0

### FR-03 — Email Account Management

Pengguna dapat mengelola akun email yang terhubung.

Capabilities:

- Add email account.
- Edit account information.
- Remove account.
- Connect account.
- Reconnect account.
- Disconnect account.
- Test connection.
- Enable or disable synchronization.
- Assign account name.
- Assign tags or groups.
- Search and filter accounts.

Account properties:

- Email address.
- Display name.
- Provider.
- Connection method.
- Connection status.
- Synchronization status.
- Last synchronized timestamp.
- Last successful connection.
- Tags.
- Created date.
- Updated date.

Priority: P0

### FR-04 — Provider Connection

Aplikasi menyediakan halaman konfigurasi berdasarkan email provider.

Gmail:

- OAuth 2.0 authorization.
- Read-only Gmail access.
- Token refresh.
- Connection verification.

Outlook:

- Microsoft OAuth 2.0 authorization.
- Delegated Mail.Read permission.
- Token refresh.
- Connection verification.

Yahoo Mail:

- Email address.
- App Password.
- Secure IMAP connection.
- Connection verification.

Proton Mail:

- Email address.
- Display name.
- Manual access indicator.
- Open official inbox action.

Priority: P0

### FR-05 — Quick OTP Lookup

Fitur utama aplikasi untuk mencari dan menampilkan OTP terbaru.

Requirements:

- Search by email address.
- Search by display name.
- Search by tags.
- Autocomplete suggestions.
- Keyboard navigation.
- Provider indicator.
- Service or sender filter.
- Display the latest matching verification message.
- Copy OTP action.
- Manual refresh action.
- Wait for New OTP action.
- Loading, empty, stale, and error states.

Search harus mendukung pencarian sebagian alamat email secara case-insensitive.

Priority: P0

### FR-06 — OTP Information Display

Informasi yang ditampilkan:

- OTP code.
- Recipient email address.
- Sender name.
- Sender email address.
- Service name.
- Email subject.
- Received timestamp.
- Relative received time.
- Expiration status, jika diketahui.
- Last successful synchronization.

Contoh:

    Verification Code

    Service       : Starlink
    Email         : account@example.com
    Code          : 825914
    Received      : 24 seconds ago
    Received At   : 10:56:48
    Status        : Recently Received

Kode OTP tidak boleh ditampilkan apabila melewati batas retensi keamanan aplikasi.

Priority: P0

### FR-07 — Latest OTP Selection

Sistem harus memastikan bahwa kode yang ditampilkan merupakan kode terbaru yang sesuai dengan akun dan layanan yang dipilih.

Business rules:

- Gunakan timestamp penerimaan dari provider, bukan waktu sinkronisasi aplikasi.
- Pisahkan kode berdasarkan akun, layanan, dan tujuan verifikasi apabila dapat diidentifikasi.
- Jangan menganggap OTP dari layanan berbeda sebagai kode pengganti.
- Abaikan pesan duplikat.
- Pesan terbaru yang gagal diproses tidak boleh menyebabkan kode lama ditampilkan sebagai kode baru.
- Pesan dengan timestamp lebih lama tidak boleh menggantikan pesan yang lebih baru.
- Jika sinkronisasi gagal, tampilkan peringatan bahwa data mungkin sudah tidak terbaru.
- Jangan menyatakan OTP masih valid apabila masa berlaku sebenarnya tidak diketahui.

Priority: P0

### FR-08 — Relative Received Time

Aplikasi menampilkan waktu penerimaan dalam format relatif.

Examples:

- Just now
- 15 seconds ago
- 1 minute ago
- 5 minutes ago
- 1 hour ago

Waktu relatif diperbarui secara otomatis tanpa reload halaman.

Timestamp absolut dapat ditampilkan melalui tooltip atau detail informasi.

Timestamp disimpan dalam UTC dan ditampilkan berdasarkan timezone pengguna.

Priority: P0

### FR-09 — Wait for New OTP

Pengguna dapat menunggu kode baru untuk akun dan layanan tertentu.

Workflow:

1. Pengguna memilih alamat email.
2. Pengguna memilih layanan jika diperlukan.
3. Pengguna menekan Wait for New OTP.
4. Aplikasi menyembunyikan kode sebelumnya.
5. Aplikasi mencatat waktu mulai menunggu.
6. Aplikasi menunggu email yang diterima setelah waktu tersebut.
7. OTP baru ditampilkan ketika pesan yang sesuai ditemukan.
8. Pengguna dapat menyalin kode atau membatalkan proses.

Requirements:

- Waiting indicator.
- Elapsed waiting time.
- Cancel waiting.
- Timeout indicator.
- Connection error indicator.
- Tidak kembali menampilkan OTP lama secara otomatis setelah timeout.

Priority: P1

### FR-10 — Realtime Updates

Aplikasi mendukung pembaruan informasi tanpa reload halaman.

Gunakan Server-Sent Events (SSE) untuk:

- New verification message notification.
- Account connection changes.
- Synchronization updates.
- Worker availability.
- New OTP availability.

Setiap event harus dibatasi berdasarkan authorization pengguna.

Kode OTP mentah tidak boleh dikirim melalui global event stream.

Priority: P1

### FR-11 — OTP Detection

Sistem dapat mengenali email verifikasi dari layanan yang dikonfigurasi.

Detection criteria:

- Trusted sender.
- Sender domain.
- Email subject.
- Verification context.
- Service-specific code format.

Supported verification formats:

- Numeric verification code.
- Alphanumeric verification code.
- Provider-specific verification format.

Sistem tidak boleh menganggap semua angka dalam email sebagai kode OTP.

Apabila terdapat beberapa kandidat kode atau hasil deteksi ambigu, aplikasi harus menampilkan status membutuhkan pemeriksaan manual.

Priority: P0

### FR-12 — OTP Rules Management

Administrator dapat mengatur aturan pendeteksian pesan verifikasi.

Rule properties:

- Rule name.
- Service name.
- Allowed sender.
- Allowed sender domain.
- Subject keywords.
- Expected code format.
- Retention policy.
- Enabled status.

Capabilities:

- Create rule.
- Edit rule.
- Delete rule.
- Enable or disable rule.
- Test rule menggunakan data simulasi.
- Validate rule configuration.

Priority: P1

### FR-13 — Email Groups and Tags

Pengguna dapat mengelompokkan email berdasarkan kebutuhan operasional.

Examples:

- Personal
- Work
- Starlink
- Infrastructure
- Desa
- Customer Accounts

Capabilities:

- Create group.
- Rename group.
- Assign tags.
- Remove tags.
- Filter by group.
- Filter by provider.

Priority: P1

### FR-14 — Connection Monitoring

Sistem memonitor kondisi koneksi email.

Connection states:

- Connected.
- Connecting.
- Syncing.
- Disconnected.
- Authentication Required.
- Rate Limited.
- Connection Error.
- Manual Access.
- Disabled.

Aplikasi menampilkan alasan kegagalan koneksi dan tindakan yang dapat dilakukan pengguna.

Priority: P0

### FR-15 — Activity Logs

Aplikasi menyimpan riwayat aktivitas operasional.

Supported events:

- Account added.
- Account removed.
- Account connected.
- Account disconnected.
- Synchronization succeeded.
- Synchronization failed.
- Verification message detected.
- Authorized OTP access.
- Authentication event.
- Settings updated.

Activity logs tidak boleh menyimpan:

- OTP code.
- Email body.
- App Password.
- OAuth access token.
- OAuth refresh token.
- Encryption key.

Priority: P1

### FR-16 — Settings

Administrator dapat mengatur:

- Application name.
- Application timezone.
- Theme preference.
- Synchronization interval.
- OTP retention duration.
- Waiting timeout.
- Session timeout.
- Log retention.
- Notification preferences.

Priority: P1

### FR-17 — Global Command Palette

Aplikasi menyediakan command palette untuk akses cepat.

Keyboard shortcut:

- macOS: Command + K
- Windows/Linux: Ctrl + K

Available actions:

- Search email.
- Navigate to page.
- Add email account.
- Open OTP Lookup.
- Refresh selected account.
- Toggle theme.

Priority: P2

---

## 7. User Experience Design

### 7.1 Design Direction

Design style: Minimalist, Modern, Professional Developer Utility.

Design references:

- Linear.
- Vercel.
- Raycast.
- 1Password.

### 7.2 Visual Principles

- Clean typography.
- Neutral color palette.
- Minimal visual noise.
- Clear information hierarchy.
- Consistent spacing.
- Subtle borders.
- Minimal shadows.
- Accessible contrast.
- Responsive layout.
- Light and dark themes.

### 7.3 Typography

- Primary font: Geist or Inter.
- OTP font: Geist Mono.
- Tabular numbers for timestamps and numerical data.

### 7.4 Layout

Desktop:

- Collapsible left sidebar.
- Top navigation.
- Main content area.
- Optional contextual panel.

Mobile:

- Compact navigation.
- Full-width search.
- Touch-friendly OTP copy button.
- Responsive account list.
- No horizontal overflow.

### 7.5 OTP Card

Primary elements:

- Provider icon.
- Service identity.
- Recipient email.
- Verification code.
- Copy button.
- Relative received time.
- Synchronization status.
- Wait for New OTP button.

The verification code must be the strongest visual element on the card.

### 7.6 Feedback States

Every interactive feature must support appropriate states:

- Idle.
- Loading.
- Success.
- Empty.
- Error.
- Disabled.
- Stale.
- Waiting.

---

## 8. Technical Architecture

### 8.1 Architecture Style

Modular Monolith with Dedicated Background Worker.

Aplikasi menggunakan satu repository dengan pemisahan antara web application, email integration layer, dan background processing.

Tidak diperlukan microservice architecture pada tahap MVP.

### 8.2 Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js App Router |
| Language | TypeScript |
| Styling | Tailwind CSS |
| UI Components | shadcn/ui |
| Icons | Lucide React |
| Forms | React Hook Form |
| Validation | Zod |
| Backend | Next.js Route Handlers |
| Email Worker | Node.js |
| Gmail Integration | Gmail API |
| Outlook Integration | Microsoft Graph |
| IMAP Integration | ImapFlow |
| Email Parsing | MailParser |
| Database | PostgreSQL |
| ORM | Drizzle ORM |
| Temporary Storage | Redis |
| Realtime | Server-Sent Events |
| Authentication | Auth.js or equivalent |
| Deployment | Docker Compose |
| Reverse Proxy | Nginx |
| Private Network | Tailscale |

### 8.3 System Components

- Web Application
- Authentication Module
- Account Management Module
- Provider Integration Module
- Email Synchronization Worker
- Verification Processing Module
- Temporary OTP Storage
- Realtime Event Module
- Activity Logging Module
- System Monitoring Module

### 8.4 Provider Adapter Architecture

Setiap email provider diimplementasikan melalui adapter independen.

Provider modules:

- Gmail Adapter.
- Outlook Adapter.
- Yahoo IMAP Adapter.
- Generic IMAP Adapter.
- Proton Manual Adapter.

Seluruh adapter menghasilkan representasi metadata email yang konsisten.

Penambahan provider baru tidak boleh membutuhkan perubahan besar pada frontend.

### 8.5 Synchronization Strategy

- Gunakan metode sinkronisasi resmi dari masing-masing provider.
- Gunakan IMAP IDLE jika tersedia.
- Gunakan polling terkontrol sebagai fallback.
- Tangani OAuth token expiration.
- Gunakan exponential backoff pada kegagalan sementara.
- Hormati rate limit provider.
- Hindari sinkronisasi berulang yang tidak diperlukan.
- Simpan synchronization cursor jika didukung.
- Jangan membaca ulang seluruh mailbox pada setiap sinkronisasi.

---

## 9. Database Requirements

### 9.1 Persistent Entities

#### Users

Menyimpan identitas pengguna, konfigurasi autentikasi, role, dan status akun.

#### Email Accounts

Menyimpan metadata akun email, provider, status koneksi, metode integrasi, dan konfigurasi sinkronisasi.

#### Provider Credentials

Menyimpan credential integrasi dalam bentuk terenkripsi dan terpisah dari data akun umum.

#### Email Groups

Menyimpan kategori pengelompokan akun.

#### Account Tags

Menyimpan hubungan antara akun email dan tags.

#### Verification Metadata

Menyimpan metadata minimum pesan verifikasi untuk ordering dan deduplication, tanpa kode OTP permanen.

#### OTP Rules

Menyimpan konfigurasi aturan pengenalan pesan verifikasi.

#### Synchronization State

Menyimpan status sinkronisasi, cursor, timestamp, dan informasi kegagalan.

#### Activity Logs

Menyimpan riwayat aktivitas operasional tanpa informasi rahasia.

#### Application Settings

Menyimpan konfigurasi global aplikasi.

### 9.2 Temporary Storage

Redis digunakan untuk:

- Short-lived verification code storage.
- Temporary synchronization state.
- Realtime events.
- Waiting session state.
- Rate limiting.

Kode OTP harus dihapus secara otomatis setelah melewati batas retensi.

Penyimpanan OTP tidak boleh masuk ke backup database permanen.

---

## 10. Security Requirements

OTPilot merupakan aplikasi dengan data sensitif karena memusatkan akses terhadap kode autentikasi.

### 10.1 Access Security

- Wajib menggunakan authentication.
- Tidak menyediakan anonymous access.
- Tidak menyediakan public OTP lookup.
- Gunakan private network sebagai default.
- Terapkan authorization pada setiap resource.
- Gunakan re-authentication untuk pengelolaan credential.
- Terapkan CSRF protection.
- Terapkan login rate limiting.

### 10.2 Credential Security

- Encrypt credentials at rest menggunakan AES-256-GCM atau mekanisme setara.
- Encryption key disimpan terpisah dari database.
- Credential tidak dikirim kembali ke frontend.
- Jangan memasukkan credential ke application logs.
- Jangan menyimpan password utama mailbox.
- Jangan menyimpan secret dalam source code.

### 10.3 OTP Security

- Gunakan temporary storage.
- Default retention maksimal 5 menit, atau lebih singkat jika expiration diketahui.
- Sembunyikan kode setelah melewati retention policy.
- Gunakan Cache-Control: no-store.
- Jangan menyimpan OTP dalam browser localStorage.
- Jangan mengirim kode melalui URL.
- Jangan memasukkan OTP ke analytics.
- Jangan menampilkan semua OTP secara massal.
- Jangan menyediakan bulk OTP export.
- Batasi akses hanya kepada pengguna yang berwenang terhadap akun tersebut.

### 10.4 Infrastructure Security

- HTTPS.
- Secure cookies.
- HttpOnly cookies.
- TLS untuk koneksi email.
- Private Docker network.
- Database tidak terekspos ke internet.
- Redis tidak terekspos ke internet.
- Non-root container jika memungkinkan.
- Secret management.
- Dependency security updates.

### 10.5 Privacy

- Read-only mailbox access jika tersedia.
- Tidak menghapus atau mengubah pesan email.
- Tidak menyimpan seluruh isi email secara permanen.
- Tidak mengirim isi email kepada AI service eksternal.
- Hanya memproses pesan yang relevan dengan kebutuhan verifikasi.

---

## 11. Non-Functional Requirements

### 11.1 Performance

Initial performance targets:

| Metric | Target |
|---|---|
| Dashboard loading | Under 2 seconds |
| Account search | Under 300 milliseconds |
| Cached OTP lookup | Under 500 milliseconds |
| Internal realtime event delivery | Under 2 seconds |
| Initial connected accounts | 20 |
| Scalability target | 100+ accounts, subject to validation |

Waktu penerimaan OTP dari provider tidak dapat dijamin karena bergantung pada jaringan, metode sinkronisasi, dan batas masing-masing provider.

### 11.2 Reliability

- Automatic worker recovery.
- Graceful shutdown.
- Connection retry.
- Exponential backoff.
- Duplicate message handling.
- Out-of-order message handling.
- Persistent synchronization metadata.
- Health monitoring.
- Graceful degradation ketika provider tidak tersedia.

### 11.3 Maintainability

- Modular architecture.
- Strong TypeScript typing.
- Consistent naming conventions.
- Centralized configuration.
- Reusable UI components.
- Clear separation of concerns.
- Unit testing.
- Integration testing.
- Documentation.

### 11.4 Accessibility

- Keyboard navigation.
- Accessible form labels.
- Visible focus states.
- Accessible contrast.
- Screen reader compatibility.
- Responsive touch targets.
- Status tidak hanya dibedakan berdasarkan warna.

---

## 12. Deployment Requirements

### 12.1 Docker Services

| Service | Responsibility |
|---|---|
| otpilot-web | Web application and backend API |
| otpilot-worker | Email synchronization |
| otpilot-postgres | Persistent database |
| otpilot-redis | Temporary storage and events |

### 12.2 Deployment Configuration

- Docker Compose.
- Named volumes untuk persistent data.
- Private Docker network.
- Container health checks.
- Restart policy.
- Environment-based configuration.
- Database migration strategy.
- Graceful shutdown.
- Resource limits jika diperlukan.
- Centralized application logging.

Hanya web application yang boleh diekspos melalui reverse proxy.

Worker, PostgreSQL, dan Redis harus berada dalam jaringan internal.

### 12.3 Backup Strategy

Backup mencakup:

- Account metadata.
- Application settings.
- OTP rules.
- Encrypted provider credentials.
- Synchronization metadata.

Backup harus terenkripsi dan tidak mencakup kode OTP sementara.

---

## 13. Error Handling

| Condition | Expected Behavior |
|---|---|
| No matching OTP | Display empty state |
| No new OTP | Display waiting state |
| Expired retention | Hide verification code |
| Provider unavailable | Display provider error |
| OAuth token expired | Attempt authorized refresh |
| Authorization revoked | Request reconnection |
| IMAP connection failed | Retry with backoff |
| Provider rate limited | Delay synchronization |
| Duplicate message | Ignore duplicate |
| Ambiguous verification code | Require manual inspection |
| Redis unavailable | Hide unavailable OTP data |
| Worker offline | Display stale data warning |
| Unauthorized account access | Reject request |
| Proton Free account | Display manual access |

---

## 14. Acceptance Criteria

### AC-01 — Account Connection

Given pengguna memiliki akun email yang didukung dan memberikan izin akses,

When pengguna menyelesaikan konfigurasi koneksi,

Then aplikasi menampilkan status koneksi yang sesuai.

### AC-02 — OTP Lookup

Given akun email terhubung dan memiliki pesan verifikasi yang sesuai,

When pengguna mencari alamat email,

Then aplikasi menampilkan kode terbaru yang relevan.

### AC-03 — Latest Message

Given terdapat dua pesan verifikasi dari layanan dan tujuan yang sama dengan timestamp berbeda,

When pengguna membuka OTP Lookup,

Then aplikasi menampilkan kode dari pesan terbaru.

### AC-04 — Out-of-Order Messages

Given pesan lama diproses setelah pesan baru,

When sinkronisasi selesai,

Then pesan lama tidak menggantikan kode yang lebih baru.

### AC-05 — Relative Time

Given pesan diterima 30 detik sebelumnya,

When pengguna melihat OTP card,

Then aplikasi menampilkan informasi 30 seconds ago dengan pembaruan waktu otomatis.

### AC-06 — Wait for New OTP

Given pengguna mengaktifkan Wait for New OTP,

When hanya terdapat pesan yang diterima sebelum proses menunggu dimulai,

Then aplikasi tidak menampilkan kode sebelumnya sebagai kode baru.

### AC-07 — Multiple Services

Given akun menerima kode dari dua layanan berbeda,

When pengguna memilih salah satu layanan,

Then aplikasi hanya menampilkan kode terbaru dari layanan yang dipilih.

### AC-08 — Stale Connection

Given provider tidak dapat dihubungi,

When pengguna melakukan OTP Lookup,

Then aplikasi menampilkan peringatan bahwa sinkronisasi tidak tersedia dan tidak mengklaim kode pasti terbaru.

### AC-09 — Security

Given pengguna belum login atau tidak memiliki permission,

When pengguna mencoba mengakses informasi OTP,

Then aplikasi menolak akses.

### AC-10 — Temporary Retention

Given kode OTP melewati retention policy,

When pengguna membuka dashboard,

Then kode tidak lagi tersedia.

### AC-11 — Proton Mail

Given pengguna menambahkan akun Proton Mail Free,

When akun ditampilkan,

Then aplikasi menyediakan shortcut inbox dengan status Manual Access.

### AC-12 — Responsive Interface

Given pengguna membuka aplikasi melalui perangkat mobile,

When pengguna mencari dan menyalin kode,

Then seluruh fitur utama dapat digunakan tanpa horizontal scrolling.

---

## 15. Development Roadmap

### Phase 1 — Foundation

- Project initialization.
- Docker development environment.
- Database setup.
- Authentication.
- Application layout.
- Theme system.
- Email account management.

### Phase 2 — Provider Integration

- Gmail adapter.
- Outlook adapter.
- Yahoo IMAP adapter.
- Proton manual adapter.
- Secure credential management.
- Connection monitoring.
- Background worker.

### Phase 3 — Core OTP Features

- Verification message detection.
- Latest OTP selection.
- Account search.
- OTP card.
- Relative received time.
- Copy action.
- Temporary storage.
- Retention policy.

### Phase 4 — Realtime Experience

- Server-Sent Events.
- Wait for New OTP.
- Automatic UI updates.
- Synchronization feedback.
- Reconnection handling.
- Email groups and tags.

### Phase 5 — Production Readiness

- Custom OTP rules.
- Activity logs.
- Security hardening.
- Unit and integration testing.
- Performance testing.
- Backup and recovery.
- Deployment documentation.

### Future Improvements

- Multi-user support.
- Role-based access control.
- Account-level access control.
- Passkey authentication.
- Advanced monitoring.
- Additional email providers.
- Progressive Web App.
- Official Proton Mail integration if available.

---

## 16. MVP Scope

The MVP is considered complete when:

- Administrator can securely log in.
- Administrator can manage at least 20 authorized email accounts.
- Gmail, Outlook, and eligible Yahoo accounts support automatic synchronization.
- Proton Mail accounts support manual access.
- Users can search accounts by email address.
- Users can retrieve the latest relevant verification code.
- Received time is displayed accurately.
- Users can copy verification codes.
- Old or expired-retention codes are not presented as new.
- Connection failures are visible.
- Credentials are encrypted.
- OTP codes are not stored permanently.
- Application can be deployed using Docker Compose.

---

## 17. Success Metrics

- Reduced time required to retrieve verification codes.
- Accurate selection of the latest relevant message.
- Reliable provider connection handling.
- Zero unauthorized OTP exposure.
- Zero plaintext credential storage.
- Zero OTP leakage through logs.
- Successful management of the initial 20 accounts.
- Consistent usability across desktop and mobile.

---

## 18. Product Principles

1. Security first.
2. Latest relevant code only.
3. Simple user experience.
4. Provider-independent architecture.
5. Private by default.
6. Minimal data retention.
7. Official integrations only.
8. No unnecessary complexity.

OTPilot must remain a focused verification utility, not a general-purpose email client.