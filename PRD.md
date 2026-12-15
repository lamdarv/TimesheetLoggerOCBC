# Product Requirements Document (PRD)
## OCBC Timesheet Logger & Automated Excel Exporter

**Versi Dokumen:** 1.0  
**Tanggal:** 15 Desember 2026  
**Nama Proyek:** `task_logger_ocbc` (OCBC Timesheet Logger — Template 79)

---

## 1. Ringkasan Produk (Product Overview)

### 1.1 Latar Belakang
Konsultan IT yang bekerja di lingkungan OCBC diwajibkan untuk mencatat aktivitas harian (task/backlog), jam kerja, dan status kehadiran secara rutin, serta mengumpulkan laporan bulanan menggunakan template resmi Excel **Format Timesheet 79**. Pengisian manual di Excel sering memakan waktu, rawan kesalahan perhitungan jam kerja, berisiko merusak rumus bawaan Excel, serta menyulitkan rekapitulasi saat terdapat hari libur nasional maupun akhir pekan.

### 1.2 Tujuan Produk
**OCBC Timesheet Logger** adalah aplikasi web internal yang dirancang untuk:
1. Menyederhanakan pencatatan task harian dan status kehadiran melalui formulir terstruktur maupun asisten AI berbahasa natural.
2. Menyediakan ringkasan metrik kehadiran, filter rentang tanggal, dan pagination untuk memantau log kerja secara real-time.
3. Mengotomatisasi pembuatan file Excel resmi **Format Timesheet 79** (`.xlsx`) lengkap dengan pemetaan hari libur, konsolidasi multi-task harian, injeksi tanda tangan digital, serta perlindungan penuh terhadap rumus Excel bawaan.

### 1.3 Target Pengguna
- **Konsultan IT / External Vendor di OCBC** (contoh default: *IT System Analyst - OCBC*) yang membuat laporan timesheet bulanan dengan siklus cutoff standar tanggal **21 bulan sebelumnya s/d 20 bulan berjalan**.

---

## 2. Arsitektur & Tech Stack

| Komponen | Teknologi |
| :--- | :--- |
| **Framework Frontend & Backend** | Next.js `16.5.1` (App Router, Turbopack) |
| **UI Library** | React `19.3.0`, Tailwind CSS v4, Lucide React |
| **Bahasa Pemrograman** | TypeScript `5` |
| **Database & ORM** | PostgreSQL (Neon) + Prisma ORM (`@prisma/client` `6.19.3`) |
| **Excel Processing** | ExcelJS (`4.4.0`) berbasis template `Format Timesheet 79.xlsx` |
| **AI Assistant** | Google Gemini API (`@google/genai` `2.30.0`) dengan Function Calling |

---

## 3. Model Data (Database Schema)

Didefinisikan pada `prisma/schema.prisma` menggunakan PostgreSQL:

### 3.1 `Task`
Menyimpan seluruh entri log aktivitas harian dan kehadiran.
- `id` (`String`, UUID, Primary Key)
- `date` (`DateTime @db.Date`) — Tanggal aktivitas (disimpan dalam format tanggal UTC)
- `start_time` (`String`) — Jam mulai format `HH:mm` (24 jam), kosong jika tidak berstatus `Kerja`
- `end_time` (`String`) — Jam selesai format `HH:mm` (24 jam), kosong jika tidak berstatus `Kerja`
- `total_hours` (`Float`) — Total jam kerja bersih (desimal, contoh `8` atau `7.5`)
- `remarks` (`String @db.Text`) — Deskripsi aktivitas / backlog / catatan kehadiran
- `attendance_status` (`String`) — Status kehadiran: `"Kerja"`, `"Sakit"`, `"Cuti"`, atau `"Alfa"`

### 3.2 `Settings`
Menyimpan profil konsultan dan tanda tangan digital (singleton `id = "1"`).
- `id` (`String`, Primary Key, default `"1"`)
- `consultant_name` (`String`, default `"Lamda Richo Vanjaya Sumaryadi"`)
- `position` (`String`, default `"IT System Analyst - OCBC"`)
- `signature_image_path` (`String? @db.Text`) — Gambar tanda tangan `.PNG` dalam format Base64 Data URL

### 3.3 `Holiday`
Menyimpan daftar hari libur nasional maupun hari libur internal/khusus.
- `id` (`String`, UUID, Primary Key)
- `date` (`DateTime @unique @db.Date`) — Tanggal libur (unik)
- `name` (`String`) — Nama hari libur
- `type` (`String`, default `"national"`) — `"national"` (libur nasional/cuti bersama) atau `"custom"` (libur internal/khusus)
- `description` (`String? @db.Text`) — Keterangan opsional
- `created_at` (`DateTime @default(now())`)

---

## 4. Rincian Fitur Aplikasi

### 4.1 Header Navigasi & Banner Profil Konsultan (`src/app/page.tsx`)
- **Sticky Navigation Header**:
  - Logo OCBC (`/ocbc_logo.svg`), judul aplikasi **OCBC Timesheet Logger**, dan badge **Template 79**.
  - Tombol aksi cepat: **Hari Libur** (membuka `HolidayModal`), **Settings & TTD** (membuka `SettingsModal`), dan **Export to Excel** (membuka `ExportModal`).
- **Active Consultant Profile Banner**:
  - Menampilkan nama konsultan aktif, jabatan/posisi, dan status ketersediaan tanda tangan (`.PNG ready` atau `Not set`).
  - Tombol pintas **Ubah Profil & TTD** dan **Pilih Periode & Download (.xlsx)**.
- **Toast Notification**:
  - Umpan balik visual otomatis (sukses/error, durasi 3.5 detik) untuk setiap operasi simpan, edit, hapus task, dan pembaruan profil.

---

### 4.2 Pencatatan & Edit Task Harian (`src/components/TaskForm.tsx`)
Formulir utama untuk mencatat aktivitas baru (`POST /api/tasks`) maupun mengubah data yang sudah ada (`PUT /api/tasks/[id]`):
- **Status Kehadiran**: Pilihan `Kerja`, `Sakit`, `Cuti`, atau `Alfa`.
- **Tanggal**: Date picker (default: tanggal hari ini).
- **Jam Kerja & Kalkulasi Otomatis Durasi**:
  - Saat status `Kerja`, tersedia input `Start Time` (default `08:30`) dan `End Time` (default `17:30`).
  - **Aturan Potongan Istirahat**: Jika selisih waktu ≥ 5 jam (`>= 300` menit), sistem otomatis mengurangi **1 jam (60 menit)** sebagai waktu istirahat makan siang, lalu membulatkan ke 1 angka desimal (contoh: `08:30`–`17:30` = 9 jam bruto → **`8` jam** bersih). Nilai `Total Hours` tetap dapat disesuaikan manual.
  - Saat status selain `Kerja` (`Sakit`, `Cuti`, `Alfa`), `total_hours` otomatis diset `0`, jam mulai/selesai dikosongkan saat disimpan, dan `remarks` diisi sesuai status kehadiran.
- **Mode Edit**:
  - Mengklik tombol edit pada tabel mengisi formulir dengan data task terpilih, menggulir halaman ke atas, dan menampilkan tombol **Cancel Edit**.

---

### 4.3 Dashboard Analitik & Tabel Task (`src/components/TaskTable.tsx`)
Menampilkan ringkasan metrik dan daftar seluruh entri task secara interaktif:
- **4 Kartu Statistik (Analytics Summary Cards)**:
  1. **Hari Kerja**: Jumlah entri berstatus `Kerja`.
  2. **Total Jam Kerja**: Akumulasi `total_hours` dari entri berstatus `Kerja`.
  3. **Izin / Sakit / Cuti**: Gabungan hari `Sakit` + `Cuti`, dilengkapi rincian `Sakit • Cuti • Alfa`.
  4. **Slot Excel Timesheet**: Jumlah entri dibanding kapasitas maksimal **31 baris** template Excel (`X / 31`), lengkap dengan sisa baris atau peringatan jika melebihi 31 baris.
  - *Seluruh metrik otomatis menghitung ulang berdasarkan rentang tanggal yang sedang difilter.*
- **Filter Rentang Tanggal (Date Range Filter)**:
  - Dua input date picker (**Tanggal Mulai** `s/d` **Tanggal Selesai**) yang bisa diisi salah satu maupun keduanya (contoh: `21 Oktober` s/d `20 November 2026`).
  - **3 Tombol Pintas (Quick Presets)**:
    - **Siklus Aktif (21–20)**: Mengisi rentang 21–20 pada siklus timesheet berjalan.
    - **Siklus Lalu (21–20)**: Mengisi rentang 21–20 pada siklus bulan sebelumnya.
    - **Bulan Kalender Ini**: Mengisi tanggal 1 sampai hari terakhir bulan berjalan.
  - **Tombol Reset & Badge Status**: Muncul saat filter aktif untuk menghapus filter dan mengembalikan tampilan ke seluruh data.
  - **Empty State Khusus Filter**: Jika rentang tanggal tidak memiliki data, menampilkan pesan informatif dengan tombol reset cepat.
- **Tabel & Pagination**:
  - Kolom tabel: `#` (nomor urut berkelanjutan lintas halaman), `Tanggal` (format Indonesia: `DD Bulan YYYY`), `Status` (badge berwarna), `Jam Kerja`, `Total Jam`, `Deskripsi / Remarks`, dan `Aksi` (Edit & Delete dengan dialog konfirmasi).
  - **Pilihan Jumlah Baris per Halaman (Page Size)**: Default **30 hari**, dengan opsi **5 hari**, **10 hari**, **30 hari (default)**, dan **50 hari**.
  - **Kontrol Navigasi**: Tombol *Halaman Pertama* (`<<`), *Sebelumnya* (`<`), nomor halaman dinamis (maksimal 7 elemen dengan elipsis `…`), *Selanjutnya* (`>`), *Halaman Terakhir* (`>>`), serta informasi rentang data (*"Menampilkan X – Y dari Z data"*).

---

### 4.4 AI Chat Assistant — "OCBC Assistant" (`src/components/ChatAssistant.tsx` & `src/app/api/chat/route.ts`)
Asisten cerdas berbasis Google Gemini untuk mengelola timesheet menggunakan bahasa natural (Indonesia / campur Inggris):
- **Antarmuka Chat**:
  - Tombol floating **OCBC Assistant** di pojok kanan bawah.
  - Mendukung mode normal maupun **Expanded** (layar lebar), riwayat percakapan multi-turn, tombol reset chat, dan **4 Quick Suggestions** siap klik.
- **Arsitektur Model & Fallback**:
  - Menggunakan `MODEL_CHAIN` secara berurutan (`gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-3.5-flash`, `gemini-3.1-flash-lite`, `gemini-3.8-flash`) atau dapat dikunci lewat environment variable `GEMINI_MODEL`.
- **Kemampuan Read-Only Tools** (langsung dieksekusi AI):
  - `list_tasks`: Mengambil daftar task berdasarkan filter `month`/`year` atau `startDate`/`endDate`.
  - `get_timesheet_summary`: Menghitung total entri, jumlah hari unik, total jam kerja, dan rekap per status kehadiran.
- **Kemampuan Write Tools dengan Human-in-the-Loop Confirmation**:
  - AI tidak pernah langsung mengubah database; AI hanya membuat **Proposal Aksi (`pendingAction`)** melalui `propose_add_task`, `propose_add_batch_tasks`, `propose_update_task`, atau `propose_delete_task`.
  - UI menampilkan **kartu preview aksi** berisi detail field (atau daftar tanggal untuk batch) beserta tombol **Konfirmasi** dan **Batal**. Data baru tersimpan ke database setelah pengguna menekan Konfirmasi.
- **Aturan Bisnis AI**:
  - **Auto-Skip Akhir Pekan (Batch)**: `propose_add_batch_tasks` secara otomatis melewati hari Sabtu dan Minggu kecuali pengguna secara eksplisit memintanya (dideteksi melalui regex `WEEKEND_REQUESTED` dan `WEEKEND_AVOIDED`).
  - **Kalkulasi Jam Otomatis**: Menghitung `total_hours` dengan aturan potongan istirahat 1 jam jika durasi ≥ 5 jam, kecuali pengguna menyebutkan durasi secara eksplisit.

---

### 4.5 Export Excel Timesheet Format 79 (`src/components/ExportModal.tsx` & `src/app/api/export/route.ts`)
Fitur inti untuk menghasilkan file `.xlsx` resmi OCBC berdasarkan template `Format Timesheet 79.xlsx`:
- **Konfigurasi Periode di Modal Export**:
  - Input **Tanggal Mulai** dan **Tanggal Selesai** (default otomatis mengikuti siklus cutoff 21–20 saat ini).
  - **3 Tombol Preset Cepat**: *Siklus Cutoff (21–20)*, *Bulan Kalender Ini*, dan *Semua Task Tercatat*.
  - Input **Judul Periode di Header Excel** (dapat diedit bebas; otomatis terformat dari rentang tanggal).
  - Indikator pratinjau jumlah task yang cocok serta jumlah hari kalender pada rentang tersebut (dengan peringatan jika melebihi batas 31 baris).
- **Mekanisme Injeksi Excel (`GET /api/export`)**:
  - **Header**: Mengisi sel `B2` (Nama Konsultan), `B3` (Posisi), dan `B4` (Judul Periode) dengan font `Calibri 9` (memisahkan style cell agar tidak bocor ke sel lain di ExcelJS).
  - **Timeline Kalender & Baris Data (`8`–`38`)**:
    - Mengiterasi setiap hari kalender dari `startDate` hingga `endDate` (maksimal **31 baris**, baris `8` s/d `38`).
    - **Konsolidasi Multi-Task**: Jika terdapat lebih dari 1 task pada tanggal yang sama, semuanya digabung ke dalam **1 baris** (jam mulai paling awal, jam selesai paling akhir, total jam dijumlahkan, dan `remarks` digabung per baris baru) agar tidak melampaui kapasitas baris.
    - **Hari Kerja (`Kerja`)**: Mengisi `B` (jam mulai format `hh:mm`), `C` (`"-"`), `D` (jam selesai format `hh:mm`), `E` (total jam numerik), dan `F:I` merged (remarks).
    - **Sakit / Cuti / Alfa**: Kolom `B` dan `D` dikosongkan, `E` diisi `0`, dan `F` diisi persis nama status (`"Sakit"`, `"Cuti"`, atau `"Alfa"`) agar rumus `COUNTIF` pada template tetap akurat.
    - **Akhir Pekan & Hari Libur**: Jika tidak ada task pada hari Sabtu/Minggu atau tanggal yang terdaftar di tabel `Holiday`, kolom `B:I` di-merge dan diisi nama hari (*Sabtu*/*Minggu*) atau nama hari libur dengan font miring (*italic*).
  - **Proteksi Rumus**: Baris `41`–`47` dibiarkan sepenuhnya utuh agar seluruh rumus rekap bawaan template (total jam, hari kerja, sakit, cuti) tetap berfungsi.
  - **Injeksi Tanda Tangan & Kolom Persetujuan**:
    - Gambar `.PNG` tanda tangan dari `Settings` disisipkan ke area `C50:E53` (di bawah *"Tanda Tangan Pegawai"*).
    - Area `F49` (*"Disetujui Oleh"*) dibiarkan kosong.
  - **Output**: File diunduh dengan nama `Timesheet_<Nama_Konsultan>_<startDate>_sd_<endDate>.xlsx`.

---

### 4.6 Manajemen Hari Libur (`src/components/HolidayModal.tsx` & `src/app/api/holidays/route.ts`)
Mengelola kalender hari libur agar otomatis ditandai saat export Excel:
- **Sinkronisasi Hari Libur Nasional Otomatis**:
  - Tombol **Sync Libur Nasional 2026** memanggil `POST /api/holidays` dengan `action: "sync"`.
  - Mengambil data dari API publik `APIHariLibur_V2` (GitHub) dengan fallback ke `Nager.Date API` (`/api/v3/PublicHolidays/{year}/ID`), lalu melakukan `upsert` ke tabel `Holiday` untuk tahun target dan tahun berikutnya.
- **Tambah Hari Libur Manual**:
  - Input tanggal, nama hari libur, dan tipe (`custom` atau `national`).
- **Daftar & Hapus Hari Libur**:
  - Menampilkan daftar hari libur terurut berdasarkan tanggal, lengkap dengan badge tipe (*Nasional* / *Khusus*) dan tombol hapus (`DELETE /api/holidays?id=...`).

---

### 4.7 Pengaturan Profil & Tanda Tangan (`src/components/SettingsModal.tsx` & `src/app/api/settings/route.ts`)
- Mengubah **Nama Konsultan** (`consultant_name`) dan **Posisi / Jabatan** (`position`).
- Mengunggah file tanda tangan berformat **`.PNG`** (disarankan transparan), dikonversi di sisi klien menjadi Base64 Data URL melalui `FileReader`, dilengkapi pratinjau gambar serta opsi hapus tanda tangan.

---

## 5. Daftar API Endpoints

| Method | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api/tasks` | Mengambil daftar task (mendukung filter `startDate` & `endDate` atau `month` & `year`, diurutkan `date asc`). |
| `POST` | `/api/tasks` | Membuat 1 task baru atau batch tasks (`Array` atau `{ tasks: [...] }`). |
| `DELETE` | `/api/tasks?id={id}` | Menghapus task berdasarkan query parameter `id`. |
| `PUT` | `/api/tasks/[id]` | Memperbarui data task berdasarkan path parameter `id`. |
| `DELETE` | `/api/tasks/[id]` | Menghapus task berdasarkan path parameter `id`. |
| `GET` | `/api/settings` | Mengambil pengaturan profil & tanda tangan konsultan (`id = "1"`). |
| `POST` | `/api/settings` | Menyimpan/memperbarui pengaturan profil & tanda tangan (`upsert`). |
| `GET` | `/api/holidays` | Mengambil daftar hari libur (opsional filter `year`). |
| `POST` | `/api/holidays` | Sinkronisasi hari libur nasional (`action: "sync"`) atau tambah hari libur manual. |
| `DELETE` | `/api/holidays?id={id}` | Menghapus hari libur berdasarkan `id`. |
| `GET` | `/api/export` | Menghasilkan dan mengunduh file `.xlsx` berbasis `Format Timesheet 79.xlsx`. |
| `POST` | `/api/chat` | Memproses percakapan AI (`OCBC Assistant`), menjalankan read tools, dan mengembalikan `pendingAction`. |

---

## 6. Batasan & Persyaratan Non-Fungsional

1. **Kapasitas Template Excel**: Template `Format Timesheet 79.xlsx` hanya menyediakan **31 baris** entri harian (baris `8` s/d `38`). Sistem menjaga agar injeksi tidak pernah melewati baris `38` untuk melindungi rumus pada baris `41`–`47`.
2. **Konsistensi Zona Waktu**: Penyimpanan dan filter tanggal `DATE` menggunakan konstruksi UTC (`Date.UTC(...)`) untuk mencegah pergeseran hari akibat perbedaan zona waktu server/klien.
3. **Format Tanda Tangan**: Hanya menerima file `.PNG` untuk kompatibilitas injeksi gambar ExcelJS ke range `C50:E53`.
4. **Keamanan & Akses AI**: Endpoint `/api/chat` membutuhkan `GEMINI_API_KEY` di environment dan memiliki batas `maxDuration = 60` detik. Semua operasi tulis dari AI wajib melalui konfirmasi pengguna di UI.
