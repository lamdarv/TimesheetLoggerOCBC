# Product Requirements Document (PRD)

## OCBC Timesheet Logger, Automated Excel Exporter & Daily Workspace

**Versi Dokumen:** 3.1 (Multi-User + Standalone Task & Notes Workspace with Custom Labels & Image Attachments)

**Tanggal:** 21 Desember 2026

**Nama Proyek:** `task_logger_ocbc` (OCBC Timesheet Logger — Template 79)

## 1. Ringkasan Produk (Product Overview)

### 1.1 Latar Belakang

Konsultan IT yang bekerja di lingkungan OCBC diwajibkan untuk mencatat aktivitas harian (task/backlog), jam kerja, dan status kehadiran secara rutin, serta mengumpulkan laporan bulanan menggunakan template resmi Excel **Format Timesheet 79**. Pengisian manual di Excel sering memakan waktu, rawan kesalahan perhitungan jam kerja, berisiko merusak rumus bawaan Excel, serta menyulitkan rekapitulasi saat terdapat hari libur nasional maupun akhir pekan.

Selain pencatatan timesheet formal, konsultan dalam aktivitas kerja sehari-hari juga membutuhkan ruang kerja pribadi yang ringan untuk mengelola daftar *to-do* harian serta menyimpan catatan penting jangka panjang—seperti arahan dari atasan, tangkapan layar (*screenshot*) referensi, maupun kumpulan *SQL query* operasional—tanpa mencampuri data laporan Excel bulanan.

Untuk mendukung penggunaan oleh beberapa konsultan dalam satu tim di lingkungan jaringan kantor OCBC (yang membatasi akses layanan pihak ketiga seperti Google OAuth), sistem dilengkapi autentikasi mandiri berbasis **Username & Password** dengan isolasi data per pengguna serta pengelolaan akun terpusat oleh **Admin**.

### 1.2 Tujuan Produk

**OCBC Timesheet Logger** adalah aplikasi web internal multi-user yang dirancang untuk:

1. Menyediakan akses akun aman menggunakan kredensial internal (`username` & `password`) yang kompatibel dengan kebijakan firewall jaringan kantor OCBC, lengkap dengan kontrol pembuatan akun oleh Admin.

2. Menyederhanakan pencatatan log timesheet harian dan status kehadiran per konsultan melalui formulir terstruktur maupun asisten AI berbahasa natural.

3. Menyediakan ringkasan metrik kehadiran, filter rentang tanggal, dan pagination untuk memantau log kerja masing-masing pengguna secara real-time.

4. Mengotomatisasi pembuatan file Excel resmi **Format Timesheet 79** (`.xlsx`) lengkap dengan pemetaan hari libur nasional/khusus, konsolidasi multi-task harian, injeksi tanda tangan digital masing-masing konsultan, serta perlindungan penuh terhadap rumus Excel bawaan.

5. Menyediakan **Halaman Task & Notes Workspace terpisah** yang ringkas dan bebas dari kompleksitas sistem tiket formal, mencakup *Smart Daily Checklist* untuk eksekusi kerja harian serta *Important Notes & Query Vault* dengan **label/kategori kustom (CRUD)**, dukungan **lampiran gambar**, dan fitur *1-click copy* untuk query SQL.

### 1.3 Target Pengguna & Peran (User Roles)

* **Admin (`ADMIN`)**: Konsultan koordinator yang mengelola master akun pengguna (membuat akun baru, mengatur ulang password, atau menonaktifkan/menghapus akun) sekaligus memiliki seluruh akses pencatatan timesheet dan ruang kerja pribadi.

* **Konsultan IT / External Vendor (`USER`)**: Anggota tim konsultan di OCBC (contoh: *IT System Analyst - OCBC*) yang mencatat aktivitas harian, mengelola profil & tanda tangan digital pribadi, mengekspor laporan timesheet bulanan dengan siklus cutoff standar tanggal **21 bulan sebelumnya s/d 20 bulan berjalan**, serta mengelola daftar task, label kustom, & catatan kerja pribadi.

## 2. Arsitektur & Tech Stack

| Komponen | Teknologi | 
| ----- | ----- | 
| **Framework Frontend & Backend** | Next.js `16.5.1` (App Router, Turbopack) | 
| **UI Library** | React `19.3.0`, Tailwind CSS v4, Lucide React | 
| **Bahasa Pemrograman** | TypeScript `5` | 
| **Autentikasi & Keamanan** | Session JWT berbasis HTTP-only Cookie (`jose`) + Password Hashing (`bcryptjs`) | 
| **Database & ORM** | PostgreSQL (Neon) + Prisma ORM (`@prisma/client` `6.19.3`) | 
| **Excel Processing** | ExcelJS (`4.4.0`) berbasis template `Format Timesheet 79.xlsx` | 
| **AI Assistant** | Google Gemini API (`@google/genai` `2.30.0`) dengan Function Calling (Server-Side) | 

## 3. Model Data (Database Schema)

Didefinisikan pada `prisma/schema.prisma` menggunakan PostgreSQL dengan dukungan isolasi data antar-pengguna:

### 3.1 `User`

Menyimpan kredensial autentikasi dan hak akses setiap pengguna sistem.

* `id` (`String`, UUID, Primary Key)

* `username` (`String`, `@unique`) — Username unik untuk login (case-insensitive / dinormalisasi huruf kecil)

* `password_hash` (`String`) — Hash kata sandi menggunakan `bcryptjs`

* `role` (`String`, default `"USER"`) — Hak akses pengguna: `"ADMIN"` atau `"USER"`

* `created_at` (`DateTime`, `@default(now())`)

* `updated_at` (`DateTime`, `@updatedAt`)

* **Relasi**: `tasks` (`Task[]`), `settings` (`Settings?`), `daily_tasks` (`DailyTask[]`), `important_notes` (`ImportantNote[]`), `note_labels` (`NoteLabel[]`)

### 3.2 `Task` (Log Timesheet Formal)

Menyimpan seluruh entri log aktivitas harian dan kehadiran formal milik masing-masing pengguna untuk kebutuhan rekap dan ekspor Excel Format 79.

* `id` (`String`, UUID, Primary Key)

* `user_id` (`String`) — Foreign Key menuju `User.id` (`onDelete: Cascade`)

* `date` (`DateTime @db.Date`) — Tanggal aktivitas (disimpan dalam format tanggal UTC)

* `start_time` (`String`) — Jam mulai format `HH:mm` (24 jam), kosong jika tidak berstatus `Kerja`

* `end_time` (`String`) — Jam selesai format `HH:mm` (24 jam), kosong jika tidak berstatus `Kerja`

* `total_hours` (`Float`) — Total jam kerja bersih (desimal, contoh `8` atau `7.5`)

* `remarks` (`String @db.Text`) — Deskripsi aktivitas / backlog / catatan kehadiran

* `attendance_status` (`String`) — Status kehadiran: `"Kerja"`, `"Sakit"`, `"Cuti"`, atau `"Alfa"`

* **Index**: `@@index([user_id, date])`

### 3.3 `Settings`

Menyimpan profil konsultan dan tanda tangan digital untuk setiap pengguna.

* `id` (`String`, UUID, Primary Key)

* `user_id` (`String`, `@unique`) — Foreign Key 1-to-1 menuju `User.id` (`onDelete: Cascade`)

* `consultant_name` (`String`) — Nama lengkap konsultan yang tercetak di Excel

* `position` (`String`, default `"IT System Analyst - OCBC"`) — Jabatan/posisi konsultan

* `signature_image_path` (`String? @db.Text`) — Gambar tanda tangan `.PNG` dalam format Base64 Data URL

### 3.4 `Holiday` (Global)

Menyimpan daftar hari libur nasional maupun hari libur internal/khusus yang berlaku bersama untuk seluruh pengguna.

* `id` (`String`, UUID, Primary Key)

* `date` (`DateTime @unique @db.Date`) — Tanggal libur (unik)

* `name` (`String`) — Nama hari libur

* `type` (`String`, default `"national"`) — `"national"` (libur nasional/cuti bersama) atau `"custom"` (libur internal/khusus)

* `description` (`String? @db.Text`) — Keterangan opsional

* `created_at` (`DateTime @default(now())`)

### 3.5 `DailyTask` (Modul Workspace Mandiri)

Menyimpan daftar pekerjaan harian (*Smart Daily Checklist*) milik masing-masing pengguna secara terpisah dari log timesheet.

* `id` (`String`, UUID, Primary Key)

* `user_id` (`String`) — Foreign Key menuju `User.id` (`onDelete: Cascade`)

* `title` (`String`) — Judul singkat pekerjaan / *to-do*

* `description` (`String? @db.Text`) — Detail atau catatan tambahan opsional (*expandable*)

* `status` (`String`, default `"TODO"`) — Status pengerjaan: `"TODO"`, `"IN_PROGRESS"`, `"BLOCKED"`, atau `"DONE"`

* `priority` (`String`, default `"NORMAL"`) — Tingkat prioritas: `"NORMAL"` atau `"URGENT"`

* `task_date` (`DateTime @db.Date`) — Tanggal target/pembuatan task (format tanggal UTC)

* `completed_at` (`DateTime?`) — Waktu saat task ditandai selesai (`DONE`)

* `created_at` (`DateTime`, `@default(now())`)

* `updated_at` (`DateTime`, `@updatedAt`)

* **Index**: `@@index([user_id, task_date])`, `@@index([user_id, status])`

### 3.6 `NoteLabel` *(Baru — Label Dinamis Workspace)*

Menyimpan daftar label/kategori kustom untuk mengelompokkan catatan penting milik masing-masing pengguna.

* `id` (`String`, UUID, Primary Key)

* `user_id` (`String`) — Foreign Key menuju `User.id` (`onDelete: Cascade`)

* `name` (`String`) — Nama label (contoh: `"SQL Query"`, `"Arahan Atasan"`, `"UAT / Testing"`, `"Lainnya"`, atau label buatan user)

* `color` (`String`, default `"slate"`) — Kode warna badge/chip label (contoh: `"blue"`, `"amber"`, `"emerald"`, `"rose"`, `"slate"`, atau kode hex)

* `is_default` (`Boolean`, default `false`) — Penanda label bawaan hasil *seeding* awal saat user dibuat

* `created_at` (`DateTime`, `@default(now())`)

* `updated_at` (`DateTime`, `@updatedAt`)

* **Constraint & Index**: `@@unique([user_id, name])`, `@@index([user_id])`

* **Relasi**: `notes` (`ImportantNote[]`)

### 3.7 `ImportantNote` *(Diperbarui — Relasi Label & Lampiran Gambar)*

Menyimpan catatan penting jangka panjang, potongan *SQL query*, serta lampiran gambar milik masing-masing pengguna.

* `id` (`String`, UUID, Primary Key)

* `user_id` (`String`) — Foreign Key menuju `User.id` (`onDelete: Cascade`)

* `label_id` (`String?`) — Foreign Key menuju `NoteLabel.id` (`onDelete: Set Null`) *(menggantikan enum statis `category`; jika label dihapus, catatan tetap aman tanpa ikut terhapus)*

* `title` (`String`) — Judul catatan atau nama query

* `content` (`String @db.Text`) — Isi catatan atau skrip query

* `images` (`String[]`, default `[]`) — Daftar gambar lampiran dalam format Base64 Data URL (atau URL penyimpanan objek) dengan batas maksimal ukuran & jumlah per catatan *(Baru)*

* `is_code` (`Boolean`, default `false`) — Penanda apakah isi catatan ditampilkan dalam blok kode *monospace* dengan tombol *1-click copy*

* `is_pinned` (`Boolean`, default `false`) — Penanda agar catatan selalu disematkan di posisi teratas

* `created_at` (`DateTime`, `@default(now())`)

* `updated_at` (`DateTime`, `@updatedAt`)

* **Index**: `@@index([user_id, is_pinned, updated_at])`, `@@index([user_id, label_id])`

## 4. Rincian Fitur Aplikasi

### 4.1 Autentikasi & Manajemen Sesi (`src/app/login/page.tsx` & `src/middleware.ts`)

* **Halaman Login (`/login`)**:

  * Formulir login sederhana berisi input **Username** dan **Password** (dengan tombol *show/hide password*), dilengkapi branding **OCBC Timesheet Logger**.

  * Tidak tersedia halaman registrasi publik untuk menjaga keamanan akses tim; akun baru hanya dapat dibuat oleh pengguna dengan role `ADMIN`.

* **Proteksi Route & API (`Middleware`)**:

  * Seluruh halaman aplikasi (`/`, `/workspace`) dan endpoint `/api/*` (kecuali `/login` dan `/api/auth/login`) wajib memiliki sesi JWT valid di dalam HTTP-only cookie.

  * Pengunjung tanpa sesi aktif otomatis diarahkan (*redirect*) ke `/login`.

* **Seed Akun Admin Awal**:

  * Disediakan skrip seed (`prisma/seed.ts`) untuk membuat akun `ADMIN` pertama berdasarkan environment variable (`ADMIN_USERNAME` dan `ADMIN_PASSWORD`), data awal pada tabel `Settings`, serta label default awal di `NoteLabel` (`SQL Query`, `Arahan Atasan`, `UAT / Testing`, `Lainnya`).

### 4.2 Header Navigasi & Banner Profil Konsultan (`src/app/page.tsx`)

* **Sticky Navigation Header**:

  * Logo OCBC (`/ocbc_logo.svg`), judul aplikasi **OCBC Timesheet Logger**, dan badge **Template 79**.

  * **Navigasi Halaman Utama (Tab Switcher)**:

    * **Timesheet (`/`)**: Halaman utama pencatatan jam kerja dan export Excel Format 79.

    * **Task & Notes (`/workspace`)**: Halaman kerja pribadi untuk mengelola checklist harian dan catatan penting/query.

  * **Tombol Aksi Cepat**:

    * **Kelola User** *(khusus tampil jika `user.role === "ADMIN"`, membuka `UserManagementModal`)*.

    * **Hari Libur** (membuka `HolidayModal`).

    * **Settings & TTD** (membuka `SettingsModal`).

    * **Export to Excel** (membuka `ExportModal`).

    * **Logout** (menghapus sesi cookie dan mengarahkan kembali ke `/login`).

* **Active Consultant Profile Banner**:

  * Menampilkan nama konsultan aktif, jabatan/posisi, username/role badge, serta status ketersediaan tanda tangan (`.PNG ready` atau `Not set`).

  * Tombol pintas **Ubah Profil & TTD** dan **Pilih Periode & Download (.xlsx)**.

* **Toast Notification**:

  * Umpan balik visual otomatis (sukses/error, durasi 3.5 detik) untuk setiap operasi simpan, edit, hapus data, dan pembaruan profil.

### 4.3 Manajemen Pengguna oleh Admin (`src/components/UserManagementModal.tsx`)

Modal terintegrasi di header (tanpa halaman CMS terpisah) yang hanya dapat diakses oleh pengguna dengan `role === "ADMIN"`:

* **Tambah Akun Konsultan Baru**:

  * Input: **Username** (wajib unik), **Password Awal**, **Nama Lengkap Konsultan**, **Posisi / Jabatan** (default `"IT System Analyst - OCBC"`), dan **Role** (`USER` atau `ADMIN`).

  * Saat akun dibuat (`POST /api/users`), sistem otomatis melakukan *hashing* password, membuatkan baris profil default di tabel `Settings`, serta membuatkan 4 label default di tabel `NoteLabel` (`SQL Query`, `Arahan Atasan`, `UAT / Testing`, `Lainnya`).

* **Daftar & Pengelolaan Akun**:

  * Menampilkan tabel daftar seluruh pengguna beserta `username`, nama konsultan, jabatan, `role`, dan tanggal dibuat.

  * **Reset Password**: Admin dapat mengatur ulang password pengguna tertentu jika pengguna lupa kata sandi (`PATCH /api/users/[id]`).

  * **Ubah Role / Hapus Akun**: Admin dapat mengubah role atau menghapus akun anggota tim yang sudah tidak aktif di proyek (`DELETE /api/users/[id]`), dengan validasi agar Admin tidak dapat menghapus akunnya sendiri yang sedang aktif.

### 4.4 Pencatatan & Edit Log Timesheet (`src/components/TaskForm.tsx`)

Formulir utama pada halaman `/` untuk mencatat aktivitas formal baru (`POST /api/tasks`) maupun mengubah data milik pengguna yang sedang login (`PUT /api/tasks/[id]`):

* **Status Kehadiran**: Pilihan `Kerja`, `Sakit`, `Cuti`, atau `Alfa`.

* **Tanggal**: Date picker (default: tanggal hari ini).

* **Jam Kerja & Kalkulasi Otomatis Durasi**:

  * Saat status `Kerja`, tersedia input `Start Time` (default `08:30`) dan `End Time` (default `17:30`).

  * **Aturan Potongan Istirahat**: Jika selisih waktu $\ge 5$ jam ($\ge 300$ menit), sistem otomatis mengurangi **1 jam (60 menit)** sebagai waktu istirahat makan siang, lalu membulatkan ke 1 angka desimal (contoh: `08:30`–`17:30` = $9$ jam bruto $\rightarrow$ **`8` jam** bersih). Nilai `Total Hours` tetap dapat disesuaikan manual.

  * Saat status selain `Kerja` (`Sakit`, `Cuti`, `Alfa`), `total_hours` otomatis diset `0`, jam mulai/selesai dikosongkan saat disimpan, dan `remarks` diisi sesuai status kehadiran.

* **Mode Edit**:

  * Mengklik tombol edit pada tabel mengisi formulir dengan data task terpilih, menggulir halaman ke atas, dan menampilkan tombol **Cancel Edit**.

### 4.5 Dashboard Analitik & Tabel Timesheet (`src/components/TaskTable.tsx`)

Menampilkan ringkasan metrik dan daftar seluruh entri log timesheet milik pengguna aktif secara interaktif pada halaman `/`:

* **4 Kartu Statistik (Analytics Summary Cards)**:

  1. **Hari Kerja**: Jumlah entri berstatus `Kerja`.

  2. **Total Jam Kerja**: Akumulasi `total_hours` dari entri berstatus `Kerja`.

  3. **Izin / Sakit / Cuti**: Gabungan hari `Sakit` + `Cuti`, dilengkapi rincian `Sakit • Cuti • Alfa`.

  4. **Slot Excel Timesheet**: Jumlah entri dibanding kapasitas maksimal **31 baris** template Excel (`X / 31`), lengkap dengan sisa baris atau peringatan jika melebihi 31 baris.

  * *Seluruh metrik otomatis menghitung ulang berdasarkan rentang tanggal yang sedang difilter untuk user aktif.*

* **Filter Rentang Tanggal (Date Range Filter)**:

  * Dua input date picker (**Tanggal Mulai** `s/d` **Tanggal Selesai**) yang bisa diisi salah satu maupun keduanya.

  * **3 Tombol Pintas (Quick Presets)**: **Siklus Aktif (21–20)**, **Siklus Lalu (21–20)**, dan **Bulan Kalender Ini**.

  * **Tombol Reset & Badge Status** serta **Empty State Khusus Filter**.

* **Tabel & Pagination**:

  * Kolom tabel: `#`, `Tanggal` (format Indonesia: `DD Bulan YYYY`), `Status`, `Jam Kerja`, `Total Jam`, `Deskripsi / Remarks`, dan `Aksi` (Edit & Delete dengan konfirmasi).

  * **Pilihan Jumlah Baris per Halaman**: Default **30 hari**, dengan opsi **5**, **10**, **30**, dan **50 hari** beserta kontrol navigasi halaman lengkap.

### 4.6 Halaman Task & Notes Workspace (`/workspace`)

Halaman mandiri yang **terpisah sepenuhnya dari log timesheet dan export Excel**, dirancang untuk membantu konsultan mengatur eksekusi kerja harian serta menyimpan catatan referensi jangka panjang dalam satu tampilan dua kolom responsif:

#### A. Kolom Kiri — Smart Daily Checklist (`src/components/DailyChecklist.tsx`)

* **Quick Add Bar (Input 1 Baris)**:

  * Input teks cepat untuk menambahkan item *to-do* baru dengan menekan tombol `Enter` (`POST /api/daily-tasks`).

  * Dilengkapi pemilih **Prioritas** (`Normal` / `Urgent`) dan **Tanggal Target** (default: hari ini).

* **Auto Carry-Over (Task Tertunda)**:

  * Item dari tanggal-tanggal sebelumnya yang belum berstatus `DONE` (`TODO`, `IN_PROGRESS`, atau `BLOCKED`) otomatis ditampilkan di bagian atas daftar hari ini dengan badge penanda tanggal asalnya (misal: *"Tertunda dari 15 Des"*), agar tidak ada pekerjaan yang terlewat.

* **Manajemen Status & Checklist Ringkas**:

  * **Checkbox Selesai**: Klik satu kali untuk mengubah status antara `DONE` (dengan efek coret teks / *strikethrough* dan pencatatan `completed_at`) dan `TODO`.

  * **Badge Status Ringan**: Pilihan status `Todo`, `In Progress`, `Blocked` (untuk task yang tertahan menunggu konfirmasi/data pihak lain), dan `Done`.

  * **Expandable Detail**: Mengklik item task akan membuka area teks opsional (`description`) untuk mencatat detail tambahan tanpa membebani tampilan daftar utama.

* **Navigasi Tanggal & Filter**:

  * Pemilih tanggal (`Hari Ini`, `Kemarin`, atau pilih tanggal kalender tertentu) serta filter tampilan (`Semua`, `Belum Selesai`, `Selesai`).

#### B. Kolom Kanan — Catatan Penting & Query Vault (`src/components/ImportantNotes.tsx`)

* **Manajemen Label / Kategori Dinamis (CRUD) (`src/components/LabelManagerModal.tsx`)** *(Baru)*:

  * Menggantikan filter statis dengan daftar label dinamis milik masing-masing pengguna dari tabel `NoteLabel` (tab `Semua` tetap menjadi tab sistem permanen).

  * Pengguna dapat membuka modal **Kelola Label** langsung dari tombol di samping baris filter chip untuk:

    * **Create (`POST /api/note-labels`)**: Menambahkan label baru dengan nama unik dan pilihan warna badge.

    * **Read (`GET /api/note-labels`)**: Menampilkan seluruh label beserta jumlah catatan yang menggunakan label tersebut.

    * **Update (`PATCH /api/note-labels/[id]`)**: Mengubah nama atau warna label; perubahan langsung terrefleksi pada seluruh catatan terkait.

    * **Delete (`DELETE /api/note-labels/[id]`)**: Menghapus label dengan dialog konfirmasi; catatan yang sebelumnya memakai label tersebut **tidak ikut terhapus**, melainkan otomatis berubah menjadi tanpa label (`label_id = null` / tampil di filter `Semua`).

* **Tambah & Edit Catatan (`POST /api/notes`, `PUT /api/notes/[id]`)**:

  * Form modal atau inline editor berisi **Judul Catatan**, **Label** (dropdown dinamis dari `NoteLabel` atau opsi tanpa label), toggle **Format Kode / Query (`is_code`)**, toggle **Sematkan di Atas (`is_pinned`)**, area **Isi Catatan**, serta bagian **Lampiran Gambar**.

* **Lampiran Gambar pada Catatan (`Image Attachments`)** *(Baru)*:

  * Mendukung unggah gambar melalui tombol **Upload Gambar** (`.PNG`, `.JPG`, `.JPEG`, `.WEBP`) maupun **Paste langsung dari Clipboard (`Ctrl+V`)** di dalam editor catatan untuk mempercepat penyimpanan *screenshot*.

  * Menampilkan pratinjau *thumbnail* gambar saat membuat/mengedit catatan dengan tombol **Hapus Gambar** per item.

  * Pada kartu catatan, gambar ditampilkan dalam grid *thumbnail* ringkas yang dapat diklik untuk membuka **Lightbox / Pratinjau Ukuran Penuh**.

  * Pembatasan keamanan dan performa: maksimal **3 gambar per catatan** dengan ukuran maksimal **2 MB per file** (dikonversi menjadi Base64 Data URL di sisi klien sebelum disimpan ke kolom `images`).

* **Fitur Pin to Top**:

  * Catatan krusial (seperti ekspektasi atau arahan langsung dari atasan) yang di-pin selalu tampil pada bagian paling atas daftar dengan penanda visual khusus.

* **Blok Kode/Query & Tombol 1-Click Copy**:

  * Catatan dengan opsi `is_code = true` dirender dalam kontainer *monospace* gelap/kontras yang mudah dibaca, lengkap dengan tombol **Copy** di pojok kanan atas kartu untuk menyalin seluruh teks query ke clipboard dalam satu klik.

* **Pencarian & Filter Label Instan**:

  * Kolom *search bar* real-time untuk mencari berdasarkan judul maupun isi catatan/query, dipadukan dengan filter chip dinamis (`Semua` + seluruh `NoteLabel` milik user).

### 4.7 AI Chat Assistant — "OCBC Assistant" (`src/components/ChatAssistant.tsx` & `src/app/api/chat/route.ts`)

Asisten cerdas berbasis Google Gemini untuk mengelola timesheet pengguna aktif menggunakan bahasa natural (Indonesia / campur Inggris):

* **Eksekusi Server-Side**: Seluruh komunikasi dengan Google Gemini API dijalankan melalui endpoint `/api/chat` di server sehingga tetap berfungsi normal di jaringan kantor meskipun akses langsung ke layanan Google dibatasi pada browser klien.

* **Isolasi Data Pengguna**: Seluruh *read tools* (`list_tasks`, `get_timesheet_summary`) dan *write tools* (`propose_add_task`, `propose_add_batch_tasks`, `propose_update_task`, `propose_delete_task`) otomatis terikat pada `user_id` dari sesi yang sedang login.

* **Human-in-the-Loop Confirmation**: AI tidak pernah mengubah database secara langsung; perubahan hanya dieksekusi setelah pengguna menekan tombol **Konfirmasi** pada kartu preview aksi.

* **Aturan Bisnis AI**:

  * **Auto-Skip Akhir Pekan (Batch)**: Otomatis melewati hari Sabtu dan Minggu kecuali pengguna secara eksplisit memintanya.

  * **Kalkulasi Jam Otomatis**: Menghitung `total_hours` dengan aturan potongan istirahat 1 jam jika durasi $\ge 5$ jam.

### 4.8 Export Excel Timesheet Format 79 (`src/components/ExportModal.tsx` & `src/app/api/export/route.ts`)

Fitur inti untuk menghasilkan file `.xlsx` resmi OCBC berdasarkan template `Format Timesheet 79.xlsx` milik pengguna aktif:

* **Konfigurasi Periode di Modal Export**:

  * Input **Tanggal Mulai** dan **Tanggal Selesai** (default siklus cutoff 21–20), **3 Tombol Preset Cepat**, input **Judul Periode**, dan pratinjau jumlah task.

* **Mekanisme Injeksi Excel (`GET /api/export`)**:

  * Mengambil profil (`consultant_name`, `position`, `signature_image_path`) serta daftar `Task` milik `user_id` yang sedang login, dipadukan dengan tabel `Holiday` global.

  * **Header**: Mengisi sel `B2` (Nama Konsultan), `B3` (Posisi), dan `B4` (Judul Periode) dengan font `Calibri 9`.

  * **Timeline Kalender & Baris Data (`8`–`38`)**:

    * Mengiterasi setiap hari kalender dari `startDate` hingga `endDate` (maksimal **31 baris**).

    * **Konsolidasi Multi-Task**: Menggabungkan beberapa task pada tanggal yang sama ke dalam 1 baris.

    * **Hari Kerja (`Kerja`)**: Mengisi `B` (jam mulai `hh:mm`), `C` (`"-"`), `D` (jam selesai `hh:mm`), `E` (total jam numerik), dan `F:I` merged (remarks).

    * **Sakit / Cuti / Alfa**: Kolom `B` dan `D` dikosongkan, `E` diisi `0`, dan `F` diisi persis nama status (`"Sakit"`, `"Cuti"`, atau `"Alfa"`).

    * **Akhir Pekan & Hari Libur**: Kolom `B:I` di-merge dan diisi nama hari (*Sabtu*/*Minggu*) atau nama hari libur dengan font miring (*italic*).

  * **Proteksi Rumus & Tanda Tangan**: Baris `41`–`47` dibiarkan utuh, tanda tangan `.PNG` pengguna aktif disisipkan ke area `C50:E53`, dan area `F49` dibiarkan kosong.

  * **Output**: File diunduh dengan nama `Timesheet_<Nama_Konsultan>_<startDate>_sd_<endDate>.xlsx`.

### 4.9 Manajemen Hari Libur (`src/components/HolidayModal.tsx` & `src/app/api/holidays/route.ts`)

Mengelola kalender hari libur global agar otomatis ditandai saat export Excel untuk seluruh pengguna:

* **Sinkronisasi Hari Libur Nasional Otomatis**: Mengambil data dari `APIHariLibur_V2` dengan fallback ke `Nager.Date API` lalu melakukan `upsert` ke tabel `Holiday`.

* **Tambah & Hapus Hari Libur Manual**: Mendukung penambahan hari libur khusus/internal (`custom`) maupun nasional (`national`) serta penghapusan entri libur.

## 5. Daftar API Endpoints

Seluruh endpoint selain `/api/auth/login` wajib menyertakan sesi autentikasi valid dan melakukan validasi kepemilikan data berdasarkan `user_id` dari sesi aktif.

| Method | Endpoint | Akses | Deskripsi | 
| ----- | ----- | ----- | ----- | 
| `POST` | `/api/auth/login` | Publik | Memvalidasi `username` & `password`, lalu menetapkan HTTP-only JWT cookie. | 
| `POST` | `/api/auth/logout` | Authenticated | Menghapus cookie sesi pengguna. | 
| `GET` | `/api/auth/me` | Authenticated | Mengambil informasi pengguna yang sedang login (`id`, `username`, `role`). | 
| `GET` | `/api/users` | `ADMIN` | Mengambil daftar seluruh pengguna beserta profil `Settings`-nya. | 
| `POST` | `/api/users` | `ADMIN` | Membuat akun pengguna baru beserta data `Settings` dan `NoteLabel` default. | 
| `PATCH` | `/api/users/[id]` | `ADMIN` | Memperbarui role atau mereset password pengguna berdasarkan `id`. | 
| `DELETE` | `/api/users/[id]` | `ADMIN` | Menghapus akun pengguna berdasarkan `id` (tidak boleh akun sendiri). | 
| `GET` | `/api/tasks` | Authenticated | Mengambil daftar log timesheet milik user aktif (filter `startDate`/`endDate` atau `month`/`year`). | 
| `POST` | `/api/tasks` | Authenticated | Membuat 1 log timesheet baru atau batch untuk user aktif. | 
| `DELETE` | `/api/tasks?id={id}` | Authenticated | Menghapus log timesheet milik user aktif berdasarkan query `id`. | 
| `PUT` | `/api/tasks/[id]` | Authenticated | Memperbarui log timesheet milik user aktif berdasarkan path `id`. | 
| `DELETE` | `/api/tasks/[id]` | Authenticated | Menghapus log timesheet milik user aktif berdasarkan path `id`. | 
| `GET` | `/api/daily-tasks` | Authenticated | Mengambil daftar `DailyTask` milik user aktif (termasuk task tertunda yang belum `DONE`). | 
| `POST` | `/api/daily-tasks` | Authenticated | Menambahkan item `DailyTask` baru pada checklist harian user aktif. | 
| `PATCH` | `/api/daily-tasks/[id]` | Authenticated | Memperbarui status (`TODO`/`IN_PROGRESS`/`BLOCKED`/`DONE`), prioritas, judul, atau detail `DailyTask`. | 
| `DELETE` | `/api/daily-tasks/[id]` | Authenticated | Menghapus item `DailyTask` milik user aktif. | 
| `GET` | `/api/note-labels` | Authenticated | Mengambil daftar `NoteLabel` milik user aktif beserta jumlah catatan per label. *(Baru)* | 
| `POST` | `/api/note-labels` | Authenticated | Membuat label kustom baru untuk user aktif. *(Baru)* | 
| `PATCH` | `/api/note-labels/[id]` | Authenticated | Memperbarui nama atau warna `NoteLabel` milik user aktif. *(Baru)* | 
| `DELETE` | `/api/note-labels/[id]` | Authenticated | Menghapus `NoteLabel` milik user aktif (catatan terkait diset `label_id = null`). *(Baru)* | 
| `GET` | `/api/notes` | Authenticated | Mengambil daftar `ImportantNote` milik user aktif (diurutkan `is_pinned desc`, `updated_at desc`, opsional filter `labelId` & pencarian). | 
| `POST` | `/api/notes` | Authenticated | Membuat catatan penting, entri *Query Vault*, dan lampiran gambar baru untuk user aktif. | 
| `PUT` | `/api/notes/[id]` | Authenticated | Memperbarui isi, `label_id`, status pin, mode kode, atau daftar gambar pada `ImportantNote`. | 
| `DELETE` | `/api/notes/[id]` | Authenticated | Menghapus `ImportantNote` milik user aktif. | 
| `GET` | `/api/settings` | Authenticated | Mengambil pengaturan profil & tanda tangan milik user aktif. | 
| `POST` | `/api/settings` | Authenticated | Menyimpan/memperbarui profil & tanda tangan milik user aktif (`upsert`). | 
| `GET` | `/api/holidays` | Authenticated | Mengambil daftar hari libur global (opsional filter `year`). | 
| `POST` | `/api/holidays` | Authenticated | Sinkronisasi hari libur nasional (`action: "sync"`) atau tambah libur manual. | 
| `DELETE` | `/api/holidays?id={id}` | Authenticated | Menghapus hari libur berdasarkan `id`. | 
| `GET` | `/api/export` | Authenticated | Menghasilkan file `.xlsx` `Format Timesheet 79` untuk user aktif. | 
| `POST` | `/api/chat` | Authenticated | Memproses percakapan AI (`OCBC Assistant`) dalam konteks data timesheet user aktif. | 

## 6. Batasan & Persyaratan Non-Fungsional

1. **Pemisahan Data Operasional & Laporan Formal**: Data pada modul **Task & Notes Workspace** (`DailyTask`, `NoteLabel`, dan `ImportantNote`) bersifat independen dan tidak boleh memengaruhi perhitungan jam kerja maupun isi file ekspor Excel `Format Timesheet 79`.

2. **Batasan Lampiran Gambar pada Catatan**: Hanya menerima format gambar umum (`.PNG`, `.JPG`, `.JPEG`, `.WEBP`) dengan batas maksimal **3 gambar per catatan** dan **2 MB per gambar** agar ukuran payload API dan penyimpanan database tetap optimal.

3. **Kompatibilitas Jaringan Internal Kantor**: Sistem autentikasi tidak bergantung pada OAuth pihak ketiga (seperti Google Sign-In) agar tetap dapat diakses penuh dari jaringan kantor OCBC.

4. **Isolasi Data Multi-Tenant / Multi-User**: Setiap query baca, ubah, hapus, chat AI, maupun export Excel pada entitas `Task`, `Settings`, `DailyTask`, `NoteLabel`, dan `ImportantNote` wajib memfilter `user_id` dari token sesi di sisi server (mencegah *Insecure Direct Object Reference* / IDOR).

5. **Keamanan Kredensial**: Password wajib di-hash menggunakan `bcryptjs` (minimal 10 salt rounds) sebelum disimpan ke database, dan token sesi disimpan dalam HTTP-only, `SameSite=Lax` cookie.

6. **Kapasitas Template Excel**: Template `Format Timesheet 79.xlsx` hanya menyediakan **31 baris** entri harian (baris `8` s/d `38`). Sistem menjaga agar injeksi tidak pernah melewati baris `38` untuk melindungi rumus pada baris `41`–`47`.

7. **Konsistensi Zona Waktu**: Penyimpanan dan filter tanggal `DATE` menggunakan konstruksi UTC (`Date.UTC(...)`) untuk mencegah pergeseran hari akibat perbedaan zona waktu server/klien.

8. **Format Tanda Tangan**: Hanya menerima file `.PNG` untuk kompatibilitas injeksi gambar ExcelJS ke range `C50:E53`.