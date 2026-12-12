Aplikasi pencatat timesheet harian (kerja/sakit/cuti/alfa) untuk OCBC, dengan ekspor Excel template "Format Timesheet 79" dan asisten AI bertenaga Gemini.

## Asisten AI (chat)

Tombol 💬 di pojok kanan bawah membuka asisten chat. Contoh perintah:

- `masukkin backlog "Pengerjaan Testing Hampton A pada tanggal 15 Oktober 2026 selama 8 jam dari jam 08.00 hingga 17.00"`
- `rekap jam kerja bulan Oktober 2026`
- `ubah task 15 Oktober jadi totalnya 6 jam`
- `hapus task tanggal 15 Oktober`

Perubahan data (tambah/ubah/hapus) **tidak langsung disimpan** — asisten menampilkan kartu preview dan menunggu kamu menekan **Konfirmasi**.

Cara kerja: `src/app/api/chat/route.ts` memakai Gemini function calling. Tool baca (list/rekap) dijalankan langsung ke database; tool tulis hanya menyiapkan `pendingAction` yang dikirim balik ke `src/components/ChatAssistant.tsx` untuk preview, lalu konfirmasi memanggil endpoint `/api/tasks` yang sudah ada.

### Setup Gemini

1. Ambil API key gratis di [aistudio.google.com](https://aistudio.google.com) → *Get API key*.
2. Salin `.env.example` ke `.env.local` lalu isi `GEMINI_API_KEY`.
3. Di Vercel: `npx vercel env add GEMINI_API_KEY production` lalu deploy ulang.

Free tier Gemini berkuota **per model per project** (bisa hanya 20 request/hari per model). Karena itu route chat otomatis mencoba beberapa model berurutan saat satu model kena limit harian. Untuk memaksa satu model, set `GEMINI_MODEL` (contoh: `gemini-3.5-flash-lite`).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
