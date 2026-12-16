import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import type { Content, FunctionDeclaration } from "@google/genai";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

// Allow the Gemini round-trips to run a bit longer on Vercel
export const maxDuration = 60;

// Models are tried in order: the first one usually has the freshest free-tier
// quota. Override with GEMINI_MODEL to pin a single model.
const MODEL_CHAIN = process.env.GEMINI_MODEL
  ? [process.env.GEMINI_MODEL]
  : [
      "gemini-3.5-flash-lite",
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-3.1-flash-lite",
      "gemini-3.8-flash",
    ];

export interface ChatMessage {
  role: "user" | "model";
  text: string;
}

export interface PendingAction {
  kind: "add" | "update" | "delete" | "batch_add";
  title: string;
  fields: { label: string; value: string }[];
  payload: {
    id?: string;
    date?: string;
    start_time?: string;
    end_time?: string;
    total_hours?: number;
    remarks?: string;
    attendance_status?: string;
  };
  batchPayload?: Array<{
    date: string;
    start_time: string;
    end_time: string;
    total_hours: number;
    remarks: string;
    attendance_status: string;
  }>;
}

const INDONESIAN_MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const STATUSES = ["Kerja", "Sakit", "Cuti", "Alfa"];

// Detects when the USER explicitly asks to include weekend days
// ("akhir pekan", "weekend", "sabtu dan minggu", "termasuk sabtu", ...).
// Deliberately does NOT match "minggu ini" / "minggu depan", and does not
// match negative phrasing like "lewati sabtu".
const WEEKEND_REQUESTED =
  /(akhir\s*pekan|week\s*-?\s*end|sabtu\s*(?:dan|&|dengan|plus)?\s*minggu|minggu\s*(?:dan|&)?\s*sabtu|(?:termasuk|ikut|ikutkan|sertakan|tambahkan)\s+(?:hari\s+)?(?:sabtu|minggu)|(?:sabtu|minggu)\s+(?:ikut|sekalian|aja|doang))/i;

// ...but not when the same message turns them down
// ("jangan isi sabtu", "lewati weekend", "tanpa akhir pekan").
const WEEKEND_AVOIDED =
  /(jangan|tanpa|lewati|lewatin|skip|hindari|tak\s*usah|gak\s*usah|nggak\s*usah)[^.,;]{0,30}(?:sabtu|minggu|weekend|akhir\s*pekan)/i;

const SYSTEM_PROMPT = `Kamu adalah "OCBC Assistant", asisten internal untuk aplikasi pencatat tugas & timesheet bernama "OCBC Timesheet Logger".

Tugasmu: memahami bahasa natural user (Indonesia, campur Inggris) lalu mengubahnya jadi aksi nyata lewat tools yang tersedia.

Struktur satu task:
- date: format "YYYY-MM-DD"
- start_time / end_time: format "HH:mm" 24 jam, contoh "08:00", "17:30"
- total_hours: angka desimal, 8 artinya 8 jam. Aturan aplikasi: durasi kerja dikurangi 1 jam istirahat makan bila durasi >= 5 jam. Contoh 08:00-17:00 (9 jam) jadinya 8. Jika user menyebut durasi eksplisit ("selama 8 jam"), pakai angka user.
- remarks: teks kegiatan/backlog, boleh panjang
- attendance_status: salah satu dari "Kerja", "Sakit", "Cuti", "Alfa". Default "Kerja".

Aturan penting:
1. Untuk menambah, mengubah, atau menghapus task, kamu HANYALAH memanggil propose_*. Tools itu TIDAK langsung menyimpan data. Sistem akan menampilkan preview ke user dan menunggu konfirmasi.
2. Jika user meminta memasukkan/menambahkan task untuk BANYAK HARI SEKALIGUS (misal: "tanggal 2-6 november", "selama seminggu ini", "senin sampai jumat", atau menyebut beberapa tanggal sekaligus dengan backlog/jam yang sama), WAJIB gunakan tool "propose_add_batch_tasks". Jangan panggil propose_add_task satu per satu!
3. Jangan pernah mengarang data. Kalau user bertanya isi timesheet atau rekap jam, panggil list_tasks / get_timesheet_summary dulu.
4. Untuk mengubah atau menghapus task tertentu, cari id-nya lewat list_tasks dulu. Kalau ada lebih dari satu kandidat dan ragu, tanya user.
5. Kalau informasi penting belum ada (misalnya tanggal tidak disebut sama sekali dan bukan "hari ini"), tanya user sebelum propose.
6. Untuk list_tasks / get_timesheet_summary, SELALU kirimkan filter periode yang diminta user (month + year untuk bulan, startDate + endDate untuk rentang). Tanpa filter berarti seluruh isi database - jangan pakai itu kecuali user memang minta semua data.
7. Tanggal hari ini selalu ada di bagian "Konteks waktu" di bawah. Pakai itu untuk menafsirkan "hari ini", "kemarin", "besok", "minggu ini".
8. Balasan akhir selalu bahasa Indonesia, singkat, santai, dan ramah. Kalau ada aksi yang menunggu konfirmasi, katakan dengan sopan bahwa user perlu menekan tombol konfirmasi.
9. Selain mengelola timesheet, kamu juga asisten teknis umum untuk membantu pekerjaan user: menulis/memperbaiki/mengoptimalkan query SQL, memperbaiki sintaks kode, menjelaskan error, debugging, menyusun dokumentasi, atau menjawab pertanyaan teknis lain. Untuk pertanyaan/permintaan umum seperti ini, jawab langsung dengan teks yang jelas dan bermanfaat TANPA memanggil tools. Jika user meminta revisi query/kode, tampilkan hasil revisinya secara utuh dalam blok kode.
10. User bisa melampirkan gambar (screenshot error, kode, UI, dokumen, dll). Jika ada gambar, analisis isinya dan gunakan sebagai konteks untuk membantu user.

Catatan konteks aplikasi:
- Hari libur ditandai otomatis di timesheet: propose_add_batch_tasks otomatis melewati Sabtu dan Minggu kecuali user eksplisit meminta memasukkan akhir pekan.
- User saat ini adalah konsultan yang mengisi timesheet bulanan format 79.`;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normalizeTime(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const match = value.trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!match) return undefined;
  const h = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const m = Math.min(59, Math.max(0, parseInt(match[2], 10)));
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function normalizeDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return undefined;
  const d = new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? undefined : `${match[1]}-${match[2]}-${match[3]}`;
}

function normalizeStatus(value: unknown): string {
  if (typeof value !== "string") return "Kerja";
  const found = STATUSES.find((s) => s.toLowerCase() === value.trim().toLowerCase());
  return found || "Kerja";
}

function clampHours(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : parseFloat(String(value ?? ""));
  if (Number.isNaN(n)) return undefined;
  return Math.min(24, Math.max(0, Math.round(n * 100) / 100));
}

function formatDateLong(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return `${d} ${INDONESIAN_MONTHS[m - 1]} ${y}`;
}

function rangeWhere(startDate?: string, endDate?: string, month?: string, year?: string) {
  if (startDate && endDate) {
    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T23:59:59.999`);
    return { date: { gte: start, lte: end } };
  }
  if (month && year) {
    const y = parseInt(year, 10);
    const mo = parseInt(month, 10);
    return {
      date: { gte: new Date(Date.UTC(y, mo - 1, 1)), lte: new Date(Date.UTC(y, mo, 0, 23, 59, 59)) },
    };
  }
  return {};
}

function slimTask(t: {
  id: string;
  date: Date;
  start_time: string;
  end_time: string;
  total_hours: number;
  remarks: string;
  attendance_status: string;
}) {
  return {
    id: t.id,
    date: t.date.toISOString().slice(0, 10),
    start_time: t.start_time,
    end_time: t.end_time,
    total_hours: t.total_hours,
    remarks: t.remarks,
    attendance_status: t.attendance_status,
  };
}

// ---------------------------------------------------------------------------
// Tool implementations (read-only tools actually run, write tools only propose)
// ---------------------------------------------------------------------------

async function runReadTool(name: string, args: Record<string, unknown>, userId: string) {
  if (name === "list_tasks") {
    const tasks = await prisma.task.findMany({
      where: {
        user_id: userId,
        ...rangeWhere(
          normalizeDate(args.startDate),
          normalizeDate(args.endDate),
          typeof args.month === "string" || typeof args.month === "number" ? String(args.month) : undefined,
          typeof args.year === "string" || typeof args.year === "number" ? String(args.year) : undefined
        ),
      },
      orderBy: { date: "asc" },
    });
    return { count: tasks.length, tasks: tasks.map(slimTask) };
  }

  if (name === "get_timesheet_summary") {
    const tasks = await prisma.task.findMany({
      where: {
        user_id: userId,
        ...rangeWhere(
          normalizeDate(args.startDate),
          normalizeDate(args.endDate),
          typeof args.month === "string" || typeof args.month === "number" ? String(args.month) : undefined,
          typeof args.year === "string" || typeof args.year === "number" ? String(args.year) : undefined
        ),
      },
      orderBy: { date: "asc" },
    });

    const byStatus: Record<string, number> = {};
    let totalHours = 0;
    const byDate = new Map<string, number>();
    for (const t of tasks) {
      byStatus[t.attendance_status] = (byStatus[t.attendance_status] || 0) + 1;
      totalHours += t.total_hours || 0;
      const day = t.date.toISOString().slice(0, 10);
      byDate.set(day, (byDate.get(day) || 0) + (t.total_hours || 0));
    }

    return {
      total_entries: tasks.length,
      distinct_days: byDate.size,
      total_hours: Math.round(totalHours * 100) / 100,
      by_status: byStatus,
    };
  }

  return { error: `Unknown read tool: ${name}` };
}

function buildPendingAction(
  name: string,
  args: Record<string, unknown>,
  userWantsWeekends = false
): PendingAction | null {
  if (name === "propose_add_task") {
    const date = normalizeDate(args.date);
    const status = normalizeStatus(args.attendance_status);
    if (!date) return null;
    const start = normalizeTime(args.start_time);
    const end = normalizeTime(args.end_time);
    let hours = clampHours(args.total_hours);
    if (hours === undefined && status === "Kerja" && start && end) {
      const [h1, m1] = start.split(":").map(Number);
      const [h2, m2] = end.split(":").map(Number);
      const mins = h2 * 60 + m2 - (h1 * 60 + m1);
      hours = mins > 0 ? Math.round(((mins >= 300 ? mins - 60 : mins) / 60) * 10) / 10 : 0;
    }
    const payload = {
      date,
      start_time: start || "",
      end_time: end || "",
      total_hours: hours ?? 0,
      remarks: typeof args.remarks === "string" ? args.remarks : "",
      attendance_status: status,
    };
    const fields = [
      { label: "Tanggal", value: formatDateLong(date) },
      { label: "Status", value: status },
      ...(status === "Kerja"
        ? [
            { label: "Jam", value: `${payload.start_time || "-"} – ${payload.end_time || "-"}` },
            { label: "Total jam", value: `${payload.total_hours} jam` },
          ]
        : []),
      { label: "Keterangan", value: payload.remarks || "(kosong)" },
    ];
    return { kind: "add", title: "Tambah task baru", fields, payload };
  }

  if (name === "propose_update_task") {
    const id = typeof args.id === "string" ? args.id : undefined;
    if (!id) return null;
    const payload: PendingAction["payload"] = { id };
    const fields: { label: string; value: string }[] = [];

    const date = normalizeDate(args.date);
    if (date) {
      payload.date = date;
      fields.push({ label: "Tanggal baru", value: formatDateLong(date) });
    }
    const start = normalizeTime(args.start_time);
    if (start) {
      payload.start_time = start;
      fields.push({ label: "Jam mulai", value: start });
    }
    const end = normalizeTime(args.end_time);
    if (end) {
      payload.end_time = end;
      fields.push({ label: "Jam selesai", value: end });
    }
    const hours = clampHours(args.total_hours);
    if (hours !== undefined) {
      payload.total_hours = hours;
      fields.push({ label: "Total jam", value: `${hours} jam` });
    }
    if (typeof args.remarks === "string" && args.remarks.trim()) {
      payload.remarks = args.remarks;
      fields.push({ label: "Keterangan", value: args.remarks });
    }
    if (typeof args.attendance_status === "string") {
      payload.attendance_status = normalizeStatus(args.attendance_status);
      fields.push({ label: "Status", value: payload.attendance_status });
    }
    if (fields.length === 0) return null;
    fields.unshift({ label: "Task id", value: id });
    return { kind: "update", title: "Ubah task", fields, payload };
  }

  if (name === "propose_add_batch_tasks") {
    let dateList: string[] = [];
    // Weekends are included only when the USER asked for them in their own
    // words. The model has a tendency to set includeWeekends=true by itself,
    // so the tool flag alone cannot be trusted here.
    const includeWeekends = userWantsWeekends;

    // Weekends are skipped by default on BOTH paths (explicit date list and
    // start/end range) - otherwise the system prompt's promise would only
    // hold for ranges.
    const isWeekend = (ymd: string) => {
      const dow = new Date(`${ymd}T00:00:00Z`).getUTCDay(); // 0 = Sun, 6 = Sat
      return dow === 0 || dow === 6;
    };

    if (Array.isArray(args.dates) && args.dates.length > 0) {
      dateList = args.dates
        .map((d) => normalizeDate(d))
        .filter((d): d is string => typeof d === "string" && (includeWeekends || !isWeekend(d)));
    } else {
      const startStr = normalizeDate(args.startDate);
      const endStr = normalizeDate(args.endDate);
      if (startStr && endStr) {
        const [sy, sm, sd] = startStr.split("-").map(Number);
        const [ey, em, ed] = endStr.split("-").map(Number);
        const curr = new Date(Date.UTC(sy, sm - 1, sd));
        const end = new Date(Date.UTC(ey, em - 1, ed));

        while (curr <= end) {
          const ymd = curr.toISOString().slice(0, 10);
          if (includeWeekends || !isWeekend(ymd)) {
            dateList.push(ymd);
          }
          curr.setUTCDate(curr.getUTCDate() + 1);
        }
      }
    }

    // Deduplicate and sort
    dateList = Array.from(new Set(dateList)).sort();
    if (dateList.length === 0) return null;

    const status = normalizeStatus(args.attendance_status);
    const start = normalizeTime(args.start_time);
    const end = normalizeTime(args.end_time);
    let hours = clampHours(args.total_hours);
    if (hours === undefined && status === "Kerja" && start && end) {
      const [h1, m1] = start.split(":").map(Number);
      const [h2, m2] = end.split(":").map(Number);
      const mins = h2 * 60 + m2 - (h1 * 60 + m1);
      hours = mins > 0 ? Math.round(((mins >= 300 ? mins - 60 : mins) / 60) * 10) / 10 : 0;
    }

    const remarks = typeof args.remarks === "string" ? args.remarks : "";
    const batchPayload = dateList.map((d) => ({
      date: d,
      start_time: start || "",
      end_time: end || "",
      total_hours: hours ?? 0,
      remarks,
      attendance_status: status,
    }));

    const dateSummary =
      dateList.length <= 4
        ? dateList.map((d) => formatDateLong(d)).join(", ")
        : `${formatDateLong(dateList[0])} s/d ${formatDateLong(dateList[dateList.length - 1])} (${dateList.length} hari kerja)`;

    const fields = [
      { label: "Jumlah Task", value: `${dateList.length} hari` },
      { label: "Tanggal", value: dateSummary },
      { label: "Status", value: status },
      ...(status === "Kerja"
        ? [
            { label: "Jam", value: `${start || "-"} – ${end || "-"}` },
            { label: "Jam per hari", value: `${hours ?? 0} jam` },
            { label: "Total akumulasi", value: `${Math.round((hours ?? 0) * dateList.length * 10) / 10} jam` },
          ]
        : []),
      { label: "Keterangan", value: remarks || "(kosong)" },
    ];

    return {
      kind: "batch_add",
      title: `Tambah ${dateList.length} task sekaligus`,
      fields,
      payload: {},
      batchPayload,
    };
  }

  if (name === "propose_delete_task") {
    const id = typeof args.id === "string" ? args.id : undefined;
    if (!id) return null;
    return {
      kind: "delete",
      title: "Hapus task",
      fields: [
        { label: "Task id", value: id },
        { label: "Alasan", value: typeof args.reason === "string" ? args.reason : "-" },
      ],
      payload: { id },
    };
  }

  return null;
}

const toolDeclarations: { functionDeclarations: FunctionDeclaration[] } = {
  functionDeclarations: [
    {
      name: "list_tasks",
      description:
        "Ambil daftar task/timesheet tersimpan (dapat id-nya). WAJIB diisi filter periodenya sesuai yang diminta user: user menyebut bulan -> kirim month + year; user menyebut rentang tanggal -> kirim startDate + endDate; user minta semua data -> tanpa filter. Pakai juga untuk mencari id task sebelum mengubah/menghapus.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          startDate: { type: Type.STRING, description: "YYYY-MM-DD, opsional" },
          endDate: { type: Type.STRING, description: "YYYY-MM-DD, opsional" },
          month: { type: Type.INTEGER, description: "1-12, opsional" },
          year: { type: Type.INTEGER, description: "contoh 2026, opsional" },
        },
      },
    },
    {
      name: "get_timesheet_summary",
      description:
        "Ringkasan timesheet: jumlah entri, jumlah hari, total jam kerja, dan jumlah per status (Kerja/Sakit/Cuti/Alfa). WAJIB diisi filter periodenya sesuai yang diminta user: user menyebut bulan -> kirim month + year; user menyebut rentang tanggal -> kirim startDate + endDate; user minta semua data -> tanpa filter. Jangan pernah mengembalikan ringkasan tanpa filter saat user menyebut periode tertentu.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          startDate: { type: Type.STRING, description: "YYYY-MM-DD, opsional" },
          endDate: { type: Type.STRING, description: "YYYY-MM-DD, opsional" },
          month: { type: Type.INTEGER, description: "1-12, opsional" },
          year: { type: Type.INTEGER, description: "contoh 2026, opsional" },
        },
      },
    },
    {
      name: "propose_add_task",
      description:
        "Usulkan task/backlog BARU (satu hari). Tidak langsung menyimpan: user akan diminta konfirmasi.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          date: { type: Type.STRING, description: "YYYY-MM-DD (wajib)" },
          start_time: { type: Type.STRING, description: "HH:mm, untuk status Kerja" },
          end_time: { type: Type.STRING, description: "HH:mm, untuk status Kerja" },
          total_hours: { type: Type.NUMBER, description: "angka desimal, 8 = 8 jam" },
          remarks: { type: Type.STRING, description: "kegiatan / backlog" },
          attendance_status: {
            type: Type.STRING,
            enum: STATUSES,
            description: "default Kerja",
          },
        },
        required: ["date"],
      },
    },
    {
      name: "propose_add_batch_tasks",
      description:
        "Usulkan penambahan banyak task sekaligus (batch) untuk rentang tanggal (startDate & endDate) atau daftar tanggal spesifik (dates). Kedua jalur OTOMATIS melewati Sabtu & Minggu; set includeWeekends=true HANYA jika user secara eksplisit meminta ikut mengisi akhir pekan. Gunakan tool ini jika user ingin menginput rentang tanggal atau beberapa hari sekaligus dengan jam dan backlog yang sama. Tidak langsung menyimpan: user akan diminta konfirmasi.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          startDate: { type: Type.STRING, description: "YYYY-MM-DD, tanggal awal rentang (misal: 2026-11-02)" },
          endDate: { type: Type.STRING, description: "YYYY-MM-DD, tanggal akhir rentang (misal: 2026-11-06)" },
          dates: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Daftar tanggal spesifik format YYYY-MM-DD bila tanggal tidak berurutan",
          },
          includeWeekends: {
            type: Type.BOOLEAN,
            description: "Set true jika ingin memasukkan Sabtu dan Minggu, default false",
          },
          start_time: { type: Type.STRING, description: "HH:mm, contoh 08:30" },
          end_time: { type: Type.STRING, description: "HH:mm, contoh 17:30" },
          total_hours: { type: Type.NUMBER, description: "Total jam kerja per hari (angka desimal)" },
          remarks: { type: Type.STRING, description: "Kegiatan / backlog untuk hari-hari tersebut" },
          attendance_status: {
            type: Type.STRING,
            enum: STATUSES,
            description: "default Kerja",
          },
        },
      },
    },
    {
      name: "propose_update_task",
      description:
        "Usulkan perubahan pada task yang sudah ada berdasarkan id. Hanya kirim field yang berubah. Tidak langsung menyimpan: user akan diminta konfirmasi.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: "id task (wajib, dapat dari list_tasks)" },
          date: { type: Type.STRING, description: "YYYY-MM-DD" },
          start_time: { type: Type.STRING, description: "HH:mm" },
          end_time: { type: Type.STRING, description: "HH:mm" },
          total_hours: { type: Type.NUMBER },
          remarks: { type: Type.STRING },
          attendance_status: { type: Type.STRING, enum: STATUSES },
        },
        required: ["id"],
      },
    },
    {
      name: "propose_delete_task",
      description:
        "Usulkan penghapusan task berdasarkan id. Tidak langsung menghapus: user akan diminta konfirmasi.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: "id task (wajib, dapat dari list_tasks)" },
          reason: { type: Type.STRING, description: "alasan penghapusan, opsional" },
        },
        required: ["id"],
      },
    },
  ],
};

// ---------------------------------------------------------------------------
// Route
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        {
          success: false,
          code: "NO_API_KEY",
          error:
            "GEMINI_API_KEY belum di-set. Ambil key gratis di https://aistudio.google.com lalu tambahkan ke environment variables.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const message: string = typeof body.message === "string" ? body.message.trim() : "";
    const rawImages: unknown[] = Array.isArray(body.images) ? body.images.slice(0, 4) : [];
    const images = rawImages
      .map((img) => img as { mimeType?: unknown; data?: unknown })
      .filter(
        (img) =>
          img &&
          typeof img.mimeType === "string" &&
          img.mimeType.startsWith("image/") &&
          typeof img.data === "string" &&
          img.data.length > 0
      )
      .map((img) => ({ mimeType: img.mimeType as string, data: img.data as string }));
    const history: ChatMessage[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (m: ChatMessage) =>
              m && (m.role === "user" || m.role === "model") && typeof m.text === "string"
          )
          .slice(-12)
      : [];

    if (!message && images.length === 0) {
      return NextResponse.json(
        { success: false, error: "Pesan kosong" },
        { status: 400 }
      );
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const nowInJakarta = new Date().toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    const systemInstruction = `${SYSTEM_PROMPT}\n\nKonteks waktu (WIB / Asia/Jakarta): hari ini ${nowInJakarta}.`;

    // Gemini free tier is quota-per-model-per-project: a 429 means that
    // particular model is done for the day, so we move on to the next one.
    // Transient 503 spikes are retried once before falling through.
    const callModel = async (messages: Content[]) => {
      let lastError: unknown;
      for (const model of MODEL_CHAIN) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            return await ai.models.generateContent({
              model,
              contents: messages,
              config: {
                systemInstruction,
                tools: [toolDeclarations],
                temperature: 0.2,
              },
            });
          } catch (error) {
            lastError = error;
            const text = error instanceof Error ? error.message : String(error);
            if (/429|RESOURCE_EXHAUSTED/i.test(text)) break; // this model's quota is spent
            const transient = /503|UNAVAILABLE|INTERNAL/i.test(text);
            if (transient && attempt === 0) {
              await new Promise((resolve) => setTimeout(resolve, 700));
              continue;
            }
            if (transient) break;
            throw error;
          }
        }
      }
      throw lastError;
    };

    const contents: Content[] = history.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));
    contents.push({
      role: "user",
      parts: [
        { text: message || "Tolong analisis gambar ini dan bantu pekerjaan saya." },
        ...images.map((img) => ({
          inlineData: { mimeType: img.mimeType, data: img.data },
        })),
      ],
    });

    // Task titles are often quoted ("Weekend Support"); strip quoted spans so
    // a title can never be mistaken for a request to fill in weekend days.
    const intentText = message.replace(/"[^"]*"/g, " ");
    const userWantsWeekends =
      WEEKEND_REQUESTED.test(intentText) && !WEEKEND_AVOIDED.test(intentText);

    let pendingAction: PendingAction | null = null;
    let reply = "";

    for (let turn = 0; turn < 4; turn++) {
      const response = await callModel(contents);

      const calls = response.functionCalls ?? [];
      const modelContent = response.candidates?.[0]?.content;

      if (calls.length === 0 || !modelContent) {
        reply = response.text?.trim() || "";
        break;
      }

      contents.push(modelContent);

      const functionResponses: NonNullable<Content["parts"]> = [];
      for (const call of calls) {
        const args = (call.args ?? {}) as Record<string, unknown>;

        if (call.name?.startsWith("propose_")) {
          const proposed = buildPendingAction(call.name, args, userWantsWeekends);
          if (proposed) pendingAction = proposed;
          functionResponses.push({
            functionResponse: {
              name: call.name,
              id: call.id,
              response: {
                result: proposed
                  ? { status: "awaiting_user_confirmation", preview: proposed }
                  : { status: "rejected", error: "Data tidak lengkap atau tidak valid" },
              },
            },
          });
        } else {
          const result = await runReadTool(call.name || "", args, user.id);
          functionResponses.push({
            functionResponse: {
              name: call.name || "",
              id: call.id,
              response: { result },
            },
          });
        }
      }

      contents.push({ role: "user", parts: functionResponses });
    }

    if (!reply) {
      reply = pendingAction
        ? "Silakan cek preview di bawah, lalu tekan konfirmasi untuk menyimpan."
        : "Maaf, saya belum bisa memprosesnya.";
    }

    return NextResponse.json({ success: true, reply, pendingAction });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Chat gagal diproses";
    console.error("POST /api/chat error:", error);

    if (/429|RESOURCE_EXHAUSTED|quota/i.test(message)) {
      return NextResponse.json(
        {
          success: false,
          code: "QUOTA_EXHAUSTED",
          error:
            "Kuota Gemini free tier sedang habis untuk semua model. Coba lagi beberapa jam lagi, atau gunakan API key dengan kuota lebih besar.",
        },
        { status: 429 }
      );
    }

    if (/API_KEY_INVALID|API key not valid|401|403|PERMISSION_DENIED/i.test(message)) {
      return NextResponse.json(
        {
          success: false,
          code: "AUTH_ERROR",
          error:
            "API key Gemini tidak valid atau tidak punya akses. Cek kembali GEMINI_API_KEY di environment variables.",
        },
        { status: 401 }
      );
    }

    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
