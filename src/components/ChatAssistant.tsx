"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Send,
  X,
  Check,
  Trash2,
  Pencil,
  PlusCircle,
  RotateCcw,
  Layers,
  Maximize2,
  Minimize2,
  ImagePlus,
  AlertTriangle,
} from "lucide-react";

type ErrorKind = "quota" | "auth" | "general";

interface ChatError {
  kind: ErrorKind;
  message: string;
}

interface ImageAttachment {
  mimeType: string;
  data: string;
  preview: string;
}

interface PendingAction {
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

interface UIMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  images?: string[];
  pending?: PendingAction | null;
  state?: "waiting" | "confirmed" | "cancelled";
}

const MAX_IMAGES = 4;

async function fileToAttachment(file: File): Promise<ImageAttachment> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new window.Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Format gambar tidak didukung"));
    el.src = dataUrl;
  });

  const maxDim = 1600;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { mimeType: file.type, data: dataUrl.split(",")[1], preview: dataUrl };
  }
  ctx.drawImage(img, 0, 0, width, height);
  const preview = canvas.toDataURL("image/jpeg", 0.85);
  return { mimeType: "image/jpeg", data: preview.split(",")[1], preview };
}

const SUGGESTIONS = [
  'Masukkin task "Sprint Planning & Implementation" dari 2 - 6 November 2026 jam 08:30-17:30',
  'Masukkin backlog "Pengerjaan Testing Hampton A" tanggal 15 Oktober 2026 selama 8 jam dari jam 08.00 hingga 17.00',
  "Rekap jam kerja bulan Oktober 2026",
  "Task minggu ini apa saja?",
];

interface ChatAssistantProps {
  onDataChanged: () => void;
  suggestions?: string[];
  subtitle?: string;
}

export default function ChatAssistant({
  onDataChanged,
  suggestions = SUGGESTIONS,
  subtitle = "AI Task & Timesheet Manager",
}: ChatAssistantProps) {
  const [open, setOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [input, setInput] = useState("");
  const [images, setImages] = useState<ImageAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ChatError | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  // Auto focus input when opened
  useEffect(() => {
    if (open) {
      setTimeout(() => textareaRef.current?.focus(), 150);
    }
  }, [open]);

  const push = (msg: Omit<UIMessage, "id">) =>
    setMessages((prev) => [...prev, { ...msg, id: `${Date.now()}-${Math.random()}` }]);

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    setError(null);
    const room = MAX_IMAGES - images.length;
    if (room <= 0) {
      setError({ kind: "general", message: `Maksimal ${MAX_IMAGES} gambar per pesan.` });
      return;
    }
    try {
      const attachments = await Promise.all(
        files
          .filter((f) => f.type.startsWith("image/"))
          .slice(0, room)
          .map(fileToAttachment)
      );
      setImages((prev) => [...prev, ...attachments].slice(0, MAX_IMAGES));
    } catch (err) {
      setError({
        kind: "general",
        message: err instanceof Error ? err.message : "Gagal memproses gambar",
      });
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if ((!text && images.length === 0) || busy) return;
    setError(null);
    setInput("");
    const outgoingImages = images;
    setImages([]);
    push({ role: "user", text, images: outgoingImages.map((i) => i.preview) });
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text || "Tolong analisis gambar ini dan bantu pekerjaan saya.",
          history: messages.map((m) => ({
            role: m.role === "user" ? "user" : "model",
            text: m.text,
          })),
          images: outgoingImages.map(({ mimeType, data }) => ({ mimeType, data })),
        }),
      });
      const data = await res.json();
      if (!data.success) {
        const kind: ErrorKind =
          data.code === "QUOTA_EXHAUSTED" || res.status === 429
            ? "quota"
            : data.code === "AUTH_ERROR" || data.code === "NO_API_KEY"
            ? "auth"
            : "general";
        const err = new Error(data.error || "Gagal memproses pesan") as Error & {
          kind?: ErrorKind;
        };
        err.kind = kind;
        throw err;
      }
      push({
        role: "assistant",
        text: data.reply,
        pending: data.pendingAction || null,
        state: data.pendingAction ? "waiting" : undefined,
      });
    } catch (err) {
      const kind: ErrorKind =
        (err as { kind?: ErrorKind })?.kind ||
        (err instanceof TypeError ? "general" : "general");
      setError({
        kind,
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat menghubungi asisten",
      });
    } finally {
      setBusy(false);
    }
  };

  const resolveAction = async (msg: UIMessage, action: "confirm" | "cancel") => {
    if (msg.state !== "waiting" || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (action === "cancel") {
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, state: "cancelled" } : m))
        );
        push({ role: "assistant", text: "Oke, batal. Tidak ada yang saya simpan 👌" });
        return;
      }

      const p = msg.pending!;
      let res: Response;
      if (p.kind === "batch_add") {
        res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tasks: p.batchPayload }),
        });
      } else if (p.kind === "add") {
        res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(p.payload),
        });
      } else if (p.kind === "update") {
        res = await fetch(`/api/tasks/${p.payload.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(p.payload),
        });
      } else {
        res = await fetch(`/api/tasks/${p.payload.id}`, { method: "DELETE" });
      }

      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal menyimpan perubahan");

      onDataChanged();
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, state: "confirmed" } : m))
      );
      const verb =
        p.kind === "batch_add"
          ? `${p.batchPayload?.length || "Semua"} task berhasil disimpan sekaligus ✔️`
          : p.kind === "add"
          ? "Task berhasil disimpan ✔️"
          : p.kind === "update"
          ? "Task berhasil diperbarui ✔️"
          : "Task berhasil dihapus ✔️";
      push({ role: "assistant", text: verb });
    } catch (err) {
      setError({
        kind: "general",
        message: err instanceof Error ? err.message : "Gagal memproses perubahan",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const kindIcon = (kind: PendingAction["kind"]) => {
    switch (kind) {
      case "batch_add":
        return <Layers className="w-4 h-4 text-rose-500" />;
      case "add":
        return <PlusCircle className="w-4 h-4 text-emerald-500" />;
      case "update":
        return <Pencil className="w-4 h-4 text-amber-500" />;
      case "delete":
        return <Trash2 className="w-4 h-4 text-red-500" />;
    }
  };

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setOpen((v) => !v)}
        title="Tanya asisten AI"
        className="fixed z-50 bottom-5 right-5 w-14 h-14 rounded-full bg-gradient-to-br from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 active:scale-95 text-white shadow-xl shadow-red-600/30 flex items-center justify-center transition"
      >
        {open ? <X className="w-6 h-6" /> : <Sparkles className="w-6 h-6" />}
      </button>

      {open && (
        <div
          className={`z-50 flex flex-col bg-white dark:bg-zinc-900 overflow-hidden ${
            isExpanded
              ? "fixed inset-0 w-screen h-screen rounded-none border-0"
              : "fixed bottom-24 right-4 sm:right-6 w-[calc(100vw-2rem)] sm:w-[580px] md:w-[660px] h-[82vh] max-h-[820px] rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl"
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-red-600 to-rose-600 text-white shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-white/15">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <div className="text-sm font-semibold leading-tight">OCBC Assistant</div>
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${
                      error?.kind === "quota"
                        ? "bg-amber-400/90 text-amber-950"
                        : error?.kind === "auth"
                        ? "bg-rose-200 text-rose-900"
                        : "bg-white/15 text-white"
                    }`}
                    title={
                      error?.kind === "quota"
                        ? "Kuota Gemini sedang habis"
                        : error?.kind === "auth"
                        ? "Masalah API key Gemini"
                        : "Asisten siap digunakan"
                    }
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        error?.kind === "quota"
                          ? "bg-amber-800"
                          : error?.kind === "auth"
                          ? "bg-rose-700"
                          : "bg-emerald-400"
                      }`}
                    />
                    {error?.kind === "quota"
                      ? "Kuota habis"
                      : error?.kind === "auth"
                      ? "API key error"
                      : "Online"}
                  </span>
                </div>
                <div className="text-[11px] text-red-100/90">{subtitle}</div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setIsExpanded((v) => !v)}
                title={isExpanded ? "Perkecil jendela" : "Perbesar jendela"}
                className="p-1.5 rounded-lg hover:bg-white/20 text-white/90 hover:text-white transition"
              >
                {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                onClick={() => setMessages([])}
                title="Bersihkan percakapan"
                className="p-1.5 rounded-lg hover:bg-white/20 text-white/90 hover:text-white transition"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={() => setOpen(false)}
                title="Tutup chat"
                className="p-1.5 rounded-lg hover:bg-white/20 text-white/90 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages container */}
          <div
            ref={scrollRef}
            className={`flex-1 overflow-y-auto p-4 space-y-3.5 min-h-[220px] ${
              isExpanded ? "sm:px-8" : ""
            }`}
          >
            {messages.length === 0 && (
              <div className="space-y-3 py-2">
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Halo! Saya bisa bantu kelola timesheet harian, input task massal, atau bantu pekerjaan lain seperti SQL query dan perbaikan sintaks kode. Coba salah satu instruksi:
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {suggestions.map((s) => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="w-full text-left text-xs p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/80 hover:bg-red-50/50 dark:hover:bg-zinc-700/80 hover:border-red-300 dark:hover:border-zinc-600 transition border border-zinc-200 dark:border-zinc-700/70 text-zinc-700 dark:text-zinc-300 leading-relaxed"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className="max-w-[88%] space-y-2">
                  <div
                    className={`px-3.5 py-2.5 text-sm whitespace-pre-wrap leading-relaxed rounded-2xl ${
                      m.role === "user"
                        ? "bg-red-600 text-white rounded-br-sm shadow-sm"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 rounded-tl-sm border border-zinc-200/60 dark:border-zinc-700/60"
                    }`}
                  >
                    {m.images && m.images.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-2">
                        {m.images.map((src, idx) => (
                          <img
                            key={idx}
                            src={src}
                            alt={`Lampiran ${idx + 1}`}
                            className="max-h-40 max-w-[200px] rounded-lg border border-white/20 object-cover"
                          />
                        ))}
                      </div>
                    )}
                    {m.text}
                  </div>

                  {m.pending && (
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-3.5 shadow-sm">
                      <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-2.5 pb-2 border-b border-zinc-100 dark:border-zinc-800">
                        {kindIcon(m.pending.kind)}
                        <span>{m.pending.title}</span>
                      </div>
                      <dl className="space-y-1.5 text-xs">
                        {m.pending.fields.map((f) => (
                          <div key={f.label} className="flex gap-2">
                            <dt className="text-zinc-500 dark:text-zinc-400 w-28 shrink-0 font-medium">
                              {f.label}
                            </dt>
                            <dd className="text-zinc-800 dark:text-zinc-100 break-words flex-1">
                              {f.value}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      {m.state === "waiting" && (
                        <div className="flex gap-2 mt-3.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                          <button
                            onClick={() => resolveAction(m, "confirm")}
                            disabled={busy}
                            className="flex-1 flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm transition"
                          >
                            <Check className="w-3.5 h-3.5" /> Konfirmasi Simpan
                          </button>
                          <button
                            onClick={() => resolveAction(m, "cancel")}
                            disabled={busy}
                            className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 disabled:opacity-50 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition"
                          >
                            Batal
                          </button>
                        </div>
                      )}
                      {m.state === "confirmed" && (
                        <div className="flex items-center gap-1.5 mt-3 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <Check className="w-3.5 h-3.5" /> Tersimpan ke Database
                        </div>
                      )}
                      {m.state === "cancelled" && (
                        <div className="mt-3 pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                          Aksi dibatalkan
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {busy && (
              <div className="flex justify-start">
                <div className="px-3.5 py-2 rounded-2xl rounded-tl-sm bg-zinc-100 dark:bg-zinc-800 text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <span>Memproses instruksi…</span>
                </div>
              </div>
            )}

            {error && (
              <div
                className={`rounded-xl border px-3.5 py-3 text-xs ${
                  error.kind === "quota"
                    ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200"
                    : error.kind === "auth"
                    ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                    : "bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
                }`}
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-semibold">
                      {error.kind === "quota"
                        ? "Kuota AI sedang habis / kena rate limit"
                        : error.kind === "auth"
                        ? "Masalah API key Gemini"
                        : "Terjadi kesalahan"}
                    </div>
                    <div className="mt-1 leading-relaxed break-words">{error.message}</div>
                    {error.kind === "quota" && (
                      <div className="mt-2 pt-2 border-t border-amber-200/70 dark:border-amber-800/70 text-[11px] leading-relaxed opacity-90">
                        Tips: mulai percakapan baru, kurangi lampiran gambar, atau tunggu beberapa jam sampai kuota
                        free tier reset. Status akan kembali <span className="font-semibold">Online</span> setelah
                        berhasil mengirim pesan lagi.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Typing / Input Area */}
          <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleImageSelect}
            />
            <div className="relative flex flex-col rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 shadow-inner focus-within:ring-2 focus-within:ring-red-500/50 focus-within:border-red-500 transition">
              {images.length > 0 && (
                <div className="flex flex-wrap gap-2 p-2 border-b border-zinc-100 dark:border-zinc-700/60">
                  {images.map((img, idx) => (
                    <div key={idx} className="relative">
                      <img
                        src={img.preview}
                        alt={`Lampiran ${idx + 1}`}
                        className="w-16 h-16 object-cover rounded-lg border border-zinc-200 dark:border-zinc-700"
                      />
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        title="Hapus gambar"
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-zinc-900 text-white flex items-center justify-center hover:bg-red-600 transition"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Tulis instruksi atau prompt Anda di sini... (misal: masukin task tanggal 2-6 Nov jam 08:30-17:30, atau minta bantu perbaiki query SQL)"
                rows={isExpanded ? 5 : 3}
                className={`w-full p-3 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 outline-none resize-none placeholder:text-zinc-400 dark:placeholder:text-zinc-500 leading-relaxed ${
                  isExpanded ? "min-h-[120px] max-h-[300px]" : "min-h-[72px] max-h-[160px]"
                }`}
              />
              <div className="flex items-center justify-between px-3 py-2 border-t border-zinc-100 dark:border-zinc-700/60 bg-zinc-50/50 dark:bg-zinc-800/50 rounded-b-xl gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={busy || images.length >= MAX_IMAGES}
                    title="Lampirkan gambar (screenshot, error, query, dll)"
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700 disabled:opacity-40 text-zinc-600 dark:text-zinc-300 text-xs transition shrink-0"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Gambar</span>
                  </button>
                  <div className="text-[11px] text-zinc-400 dark:text-zinc-500 select-none truncate">
                    <span className="font-medium text-zinc-500 dark:text-zinc-400">Enter</span> kirim •{" "}
                    <span className="font-medium text-zinc-500 dark:text-zinc-400">Shift + Enter</span> baris baru
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => send()}
                  disabled={busy || (!input.trim() && images.length === 0)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-semibold shadow-sm transition active:scale-95 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
