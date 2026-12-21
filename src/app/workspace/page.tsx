"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import ChatAssistant from "@/components/ChatAssistant";
import LabelManagerModal, {
  labelColorClasses,
  type NoteLabel,
} from "@/components/LabelManagerModal";
import {
  ArrowLeft,
  Check,
  Trash2,
  Pencil,
  Plus,
  Copy,
  Pin,
  Search,
  ChevronDown,
  ChevronUp,
  Calendar,
  AlertTriangle,
  Loader2,
  ImagePlus,
  Tag,
  X,
} from "lucide-react";

interface DailyTask {
  id: string;
  title: string;
  description: string | null;
  status: "TODO" | "IN_PROGRESS" | "BLOCKED" | "DONE";
  priority: "NORMAL" | "URGENT";
  task_date: string;
  completed_at: string | null;
  created_at: string;
}

interface ImportantNote {
  id: string;
  title: string;
  content: string;
  label_id: string | null;
  label: NoteLabel | null;
  images: string[];
  is_code: boolean;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

type TaskFilter = "all" | "active" | "done";

const WORKSPACE_SUGGESTIONS = [
  "Perbaiki sintaks SQL query berikut dan jelaskan kesalahannya",
  "Buatkan query SQL untuk rekap data bulanan",
  "Bantu jelaskan error kode yang sedang saya hadapi",
  'Masukkin task "Sprint Planning" hari ini jam 08:30-17:30',
];

const MAX_NOTE_IMAGES = 3;
const MAX_NOTE_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_NOTE_IMAGE_DIMENSION = 1600;
const ALLOWED_NOTE_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
];

const STATUS_LABEL: Record<DailyTask["status"], string> = {
  TODO: "Todo",
  IN_PROGRESS: "In Progress",
  BLOCKED: "Blocked",
  DONE: "Done",
};

const STATUS_STYLE: Record<DailyTask["status"], string> = {
  TODO: "bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200",
  IN_PROGRESS: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300",
  BLOCKED: "bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300",
  DONE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300",
};

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function yesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function dateOnly(iso: string) {
  return iso.slice(0, 10);
}

function formatDateBadge(dateStr: string) {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
    reader.readAsDataURL(file);
  });
}

function dataUrlByteSize(dataUrl: string): number {
  const base64 = dataUrl.split(",")[1] || "";
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new window.Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Format gambar tidak didukung"));
    el.src = dataUrl;
  });
}

async function compressNoteImage(file: File): Promise<string> {
  const raw = await readImageAsDataUrl(file);
  const img = await loadImage(raw);
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (!width || !height) return raw;

  if (width > MAX_NOTE_IMAGE_DIMENSION || height > MAX_NOTE_IMAGE_DIMENSION) {
    const scale =
      MAX_NOTE_IMAGE_DIMENSION / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return raw;
  ctx.drawImage(img, 0, 0, width, height);

  const encode = (target: HTMLCanvasElement, mimeType: string): string => {
    let out = target.toDataURL(mimeType, 0.82);
    for (const quality of [0.7, 0.58, 0.45]) {
      if (dataUrlByteSize(out) <= MAX_NOTE_IMAGE_BYTES) break;
      out = target.toDataURL(mimeType, quality);
    }
    return out;
  };

  const webpProbe = canvas.toDataURL("image/webp", 0.82);
  const mimeType = webpProbe.startsWith("data:image/webp")
    ? "image/webp"
    : "image/jpeg";
  let output = encode(canvas, mimeType);

  if (dataUrlByteSize(output) > MAX_NOTE_IMAGE_BYTES) {
    canvas.width = Math.max(1, Math.round(width * 0.7));
    canvas.height = Math.max(1, Math.round(height * 0.7));
    const retryCtx = canvas.getContext("2d");
    if (retryCtx) {
      retryCtx.drawImage(img, 0, 0, canvas.width, canvas.height);
      output = encode(canvas, mimeType);
    }
  }

  if (dataUrlByteSize(output) > MAX_NOTE_IMAGE_BYTES) {
    throw new Error(`${file.name}: ukuran gambar masih melebihi 2 MB`);
  }
  return output;
}

export default function WorkspacePage() {
  const router = useRouter();

  // Daily checklist state
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickPriority, setQuickPriority] = useState<"NORMAL" | "URGENT">("NORMAL");
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [taskFilter, setTaskFilter] = useState<TaskFilter>("all");
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");

  // Notes state
  const [notes, setNotes] = useState<ImportantNote[]>([]);
  const [labels, setLabels] = useState<NoteLabel[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [labelFilter, setLabelFilter] = useState<string>("ALL");
  const [showLabelManager, setShowLabelManager] = useState(false);
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteLabelId, setNoteLabelId] = useState<string>("");
  const [noteIsCode, setNoteIsCode] = useState(false);
  const [noteIsPinned, setNoteIsPinned] = useState(false);
  const [noteImages, setNoteImages] = useState<string[]>([]);
  const [savingNote, setSavingNote] = useState(false);
  const [processingNoteImages, setProcessingNoteImages] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const noteFileInputRef = useRef<HTMLInputElement>(null);

  const fetchTasks = useCallback(async () => {
    setLoadingTasks(true);
    setTaskError(null);
    try {
      const res = await fetch("/api/daily-tasks", { cache: "no-store" });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal memuat daily tasks");
      setTasks(data.data || []);
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : "Gagal memuat daily tasks");
    } finally {
      setLoadingTasks(false);
    }
  }, []);

  const fetchNotes = useCallback(async () => {
    setLoadingNotes(true);
    setNoteError(null);
    try {
      const res = await fetch("/api/notes", { cache: "no-store" });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal memuat catatan");
      setNotes(data.data || []);
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : "Gagal memuat catatan");
    } finally {
      setLoadingNotes(false);
    }
  }, []);

  const fetchLabels = useCallback(async () => {
    try {
      const res = await fetch("/api/note-labels", { cache: "no-store" });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal memuat label");
      setLabels(data.data || []);
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : "Gagal memuat label");
    }
  }, []);

  useEffect(() => {
    fetchTasks();
    fetchNotes();
    fetchLabels();
  }, [fetchTasks, fetchNotes, fetchLabels]);

  // ---- Daily task handlers ----

  const handleQuickAdd = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    setTaskError(null);
    try {
      const res = await fetch("/api/daily-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          priority: quickPriority,
          task_date: selectedDate,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal menambah task");
      setQuickTitle("");
      setQuickPriority("NORMAL");
      await fetchTasks();
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : "Gagal menambah task");
    }
  };

  const updateTask = async (id: string, payload: Partial<DailyTask>) => {
    setTaskError(null);
    try {
      const res = await fetch(`/api/daily-tasks/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal memperbarui task");
      setTasks((prev) => prev.map((t) => (t.id === id ? data.data : t)));
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : "Gagal memperbarui task");
    }
  };

  const deleteTask = async (id: string) => {
    if (!confirm("Hapus task ini?")) return;
    setTaskError(null);
    try {
      const res = await fetch(`/api/daily-tasks/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal menghapus task");
      setTasks((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setTaskError(err instanceof Error ? err.message : "Gagal menghapus task");
    }
  };

  const toggleDone = (task: DailyTask) => {
    updateTask(task.id, { status: task.status === "DONE" ? "TODO" : "DONE" });
  };

  const startEditTask = (task: DailyTask) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditDesc(task.description || "");
    setExpandedTaskId(task.id);
  };

  const saveEditTask = async (id: string) => {
    const title = editTitle.trim();
    if (!title) return;
    await updateTask(id, { title, description: editDesc });
    setEditingTaskId(null);
  };

  const today = todayStr();
  const yesterday = yesterdayStr();

  const selectedDateTasks = useMemo(
    () => tasks.filter((t) => dateOnly(t.task_date) === selectedDate),
    [tasks, selectedDate]
  );

  const carryOverTasks = useMemo(() => {
    if (selectedDate !== today) return [];
    return tasks.filter(
      (t) => dateOnly(t.task_date) < today && t.status !== "DONE"
    );
  }, [tasks, selectedDate, today]);

  const applyTaskFilter = (list: DailyTask[]) => {
    if (taskFilter === "active") return list.filter((t) => t.status !== "DONE");
    if (taskFilter === "done") return list.filter((t) => t.status === "DONE");
    return list;
  };

  const visibleTodayTasks = applyTaskFilter(selectedDateTasks);
  const visibleCarryOver = applyTaskFilter(carryOverTasks);

  // ---- Note handlers ----

  const resetNoteForm = () => {
    setEditingNoteId(null);
    setNoteTitle("");
    setNoteContent("");
    setNoteLabelId("");
    setNoteIsCode(false);
    setNoteIsPinned(false);
    setNoteImages([]);
  };

  const openNewNoteForm = () => {
    resetNoteForm();
    setShowNoteForm(true);
  };

  const openEditNote = (note: ImportantNote) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNoteLabelId(note.label_id || "");
    setNoteIsCode(note.is_code);
    setNoteIsPinned(note.is_pinned);
    setNoteImages(note.images || []);
    setShowNoteForm(true);
  };

  const addNoteImages = async (files: File[]) => {
    if (files.length === 0) return;
    setNoteError(null);
    const room = MAX_NOTE_IMAGES - noteImages.length;
    if (room <= 0) {
      setNoteError(`Maksimal ${MAX_NOTE_IMAGES} gambar per catatan.`);
      return;
    }
    setProcessingNoteImages(true);
    const accepted: string[] = [];
    try {
      for (const file of files.slice(0, room)) {
        if (!ALLOWED_NOTE_IMAGE_TYPES.includes(file.type.toLowerCase())) {
          setNoteError("Format gambar harus PNG, JPG, JPEG, atau WEBP.");
          continue;
        }
        if (file.size > MAX_NOTE_IMAGE_BYTES) {
          setNoteError(`Ukuran ${file.name} melebihi 2 MB.`);
          continue;
        }
        try {
          accepted.push(await compressNoteImage(file));
        } catch (err) {
          setNoteError(
            err instanceof Error ? err.message : "Gagal memproses gambar"
          );
        }
      }
    } finally {
      setProcessingNoteImages(false);
    }
    if (accepted.length > 0) {
      setNoteImages((prev) => [...prev, ...accepted].slice(0, MAX_NOTE_IMAGES));
    }
  };

  const handleNoteImageSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    await addNoteImages(files);
  };

  const handleNotePaste = async (e: React.ClipboardEvent<HTMLFormElement>) => {
    const files = Array.from(e.clipboardData?.files || []).filter((f) =>
      f.type.startsWith("image/")
    );
    if (files.length === 0) return;
    e.preventDefault();
    await addNoteImages(files);
  };

  const removeNoteImage = (index: number) => {
    setNoteImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = noteTitle.trim();
    if (!title || savingNote || processingNoteImages) return;
    setSavingNote(true);
    setNoteError(null);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 65000);
    try {
      const isEdit = Boolean(editingNoteId);
      const res = await fetch(
        isEdit
          ? `/api/notes/${encodeURIComponent(editingNoteId as string)}`
          : "/api/notes",
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            content: noteContent,
            label_id: noteLabelId || null,
            images: noteImages,
            is_code: noteIsCode,
            is_pinned: noteIsPinned,
          }),
          signal: controller.signal,
        }
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal menyimpan catatan");
      setShowNoteForm(false);
      resetNoteForm();
      await Promise.all([fetchNotes(), fetchLabels()]);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setNoteError(
          "Waktu simpan habis. Periksa koneksi database lalu coba lagi."
        );
      } else {
        setNoteError(
          err instanceof Error ? err.message : "Gagal menyimpan catatan"
        );
      }
    } finally {
      clearTimeout(timeout);
      setSavingNote(false);
    }
  };

  const deleteNote = async (id: string) => {
    if (!confirm("Hapus catatan ini?")) return;
    setNoteError(null);
    try {
      const res = await fetch(`/api/notes/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal menghapus catatan");
      setNotes((prev) => prev.filter((n) => n.id !== id));
      fetchLabels();
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : "Gagal menghapus catatan");
    }
  };

  const togglePin = (note: ImportantNote) => {
    setNotes((prev) =>
      prev
        .map((n) => (n.id === note.id ? { ...n, is_pinned: !n.is_pinned } : n))
        .sort((a, b) => {
          if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
          return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
        })
    );
    fetch(`/api/notes/${encodeURIComponent(note.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_pinned: !note.is_pinned }),
    }).catch(() => {
      fetchNotes();
    });
  };

  const copyNote = async (note: ImportantNote) => {
    try {
      await navigator.clipboard.writeText(note.content);
      setCopiedId(note.id);
      setTimeout(() => setCopiedId((cur) => (cur === note.id ? null : cur)), 1500);
    } catch {
      setNoteError("Gagal menyalin ke clipboard");
    }
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (labelFilter === "ALL") return true;
        if (labelFilter === "NONE") return !n.label_id;
        return n.label_id === labelFilter;
      })
      .filter(
        (n) =>
          !q ||
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          (n.label?.name || "").toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      });
  }, [notes, search, labelFilter]);

  useEffect(() => {
    if (
      labelFilter !== "ALL" &&
      labelFilter !== "NONE" &&
      !labels.some((l) => l.id === labelFilter)
    ) {
      setLabelFilter("ALL");
    }
  }, [labels, labelFilter]);

  // ---- Render helpers ----

  const renderTask = (task: DailyTask, carryOverDate?: string) => {
    const isExpanded = expandedTaskId === task.id;
    const isEditing = editingTaskId === task.id;
    return (
      <div
        key={task.id}
        className="p-3 rounded-lg bg-white dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-700"
      >
        <div className="flex items-start gap-2">
          <button
            onClick={() => toggleDone(task)}
            className={`mt-0.5 w-5 h-5 shrink-0 rounded border flex items-center justify-center transition ${
              task.status === "DONE"
                ? "bg-emerald-500 border-emerald-500 text-white"
                : "border-zinc-400 hover:border-red-500"
            }`}
            title={task.status === "DONE" ? "Tandai belum selesai" : "Tandai selesai"}
          >
            {task.status === "DONE" && <Check className="w-3.5 h-3.5" />}
          </button>

          <div className="flex-1 min-w-0">
            {isEditing ? (
              <div className="space-y-2">
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full text-sm px-2 py-1 rounded border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-800"
                />
                <textarea
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Detail tambahan..."
                  rows={2}
                  className="w-full text-xs px-2 py-1 rounded border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-800"
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => saveEditTask(task.id)}
                    className="px-2 py-1 text-xs rounded bg-red-600 text-white hover:bg-red-700"
                  >
                    Simpan
                  </button>
                  <button
                    onClick={() => setEditingTaskId(null)}
                    className="px-2 py-1 text-xs rounded border border-zinc-300 dark:border-zinc-600"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                  className="w-full text-left"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`font-medium text-sm text-zinc-900 dark:text-zinc-100 ${
                        task.status === "DONE" ? "line-through text-zinc-400 dark:text-zinc-500" : ""
                      }`}
                    >
                      {task.title}
                    </span>
                    {task.priority === "URGENT" && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300">
                        <AlertTriangle className="w-3 h-3" /> URGENT
                      </span>
                    )}
                    {carryOverDate && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                        <Calendar className="w-3 h-3" /> Tertunda dari {formatDateBadge(carryOverDate)}
                      </span>
                    )}
                  </div>
                  {task.description && !isExpanded && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                      {task.description}
                    </p>
                  )}
                </button>

                {isExpanded && (
                  <div className="mt-2 space-y-2">
                    {task.description ? (
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 whitespace-pre-wrap">
                        {task.description}
                      </p>
                    ) : (
                      <p className="text-xs italic text-zinc-400">Tidak ada detail.</p>
                    )}
                    <div className="flex items-center gap-2 flex-wrap">
                      <select
                        value={task.status}
                        onChange={(e) =>
                          updateTask(task.id, {
                            status: e.target.value as DailyTask["status"],
                          })
                        }
                        className={`text-xs px-2 py-1 rounded-full font-medium border-0 ${STATUS_STYLE[task.status]}`}
                      >
                        {(Object.keys(STATUS_LABEL) as DailyTask["status"][]).map((s) => (
                          <option key={s} value={s}>
                            {STATUS_LABEL[s]}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() =>
                          updateTask(task.id, {
                            priority: task.priority === "URGENT" ? "NORMAL" : "URGENT",
                          })
                        }
                        className="text-xs px-2 py-1 rounded border border-zinc-300 dark:border-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        {task.priority === "URGENT" ? "Jadikan Normal" : "Jadikan Urgent"}
                      </button>
                      <button
                        onClick={() => startEditTask(task)}
                        className="p-1 rounded text-zinc-500 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        title="Edit task"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteTask(task.id)}
                        className="p-1 rounded text-zinc-500 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        title="Hapus task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isEditing && (
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${STATUS_STYLE[task.status]}`}
              >
                {STATUS_LABEL[task.status]}
              </span>
            )}
            {!isEditing && (
              <button
                onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                className="p-1 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                title={isExpanded ? "Tutup detail" : "Lihat detail"}
              >
                {isExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-zinc-100 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <header className="sticky top-0 z-10 flex items-center justify-between px-4 sm:px-6 py-3 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push("/")}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
            title="Kembali ke Timesheet"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="text-lg font-bold leading-tight">Workspace Saya</div>
            <div className="text-xs text-zinc-500">
              Smart Daily Checklist &amp; Important Notes / Query Vault
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Kolom Kiri: Daily Checklist */}
        <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col">
          <h2 className="font-semibold text-base mb-3">Checklist Harian</h2>

          {/* Quick Add */}
          <form onSubmit={handleQuickAdd} className="mb-4 space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Tambah task baru... (Enter untuk simpan)"
                className="flex-1 text-sm px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Tambah</span>
              </button>
            </div>
            <div className="flex gap-2">
              <select
                value={quickPriority}
                onChange={(e) =>
                  setQuickPriority(e.target.value as "NORMAL" | "URGENT")
                }
                className="text-xs px-2 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              >
                <option value="NORMAL">Prioritas: Normal</option>
                <option value="URGENT">Prioritas: Urgent</option>
              </select>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value || today)}
                className="text-xs px-2 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
              />
            </div>
          </form>

          {/* Date nav & filter */}
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button
              onClick={() => setSelectedDate(today)}
              className={`px-2.5 py-1 text-xs rounded-lg border ${
                selectedDate === today
                  ? "bg-red-600 text-white border-red-600"
                  : "border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
            >
              Hari Ini
            </button>
            <button
              onClick={() => setSelectedDate(yesterday)}
              className={`px-2.5 py-1 text-xs rounded-lg border ${
                selectedDate === yesterday
                  ? "bg-red-600 text-white border-red-600"
                  : "border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
            >
              Kemarin
            </button>
            <span className="text-xs text-zinc-500">
              Tanggal: {formatDateBadge(selectedDate)}
            </span>
            <select
              value={taskFilter}
              onChange={(e) => setTaskFilter(e.target.value as TaskFilter)}
              className="ml-auto text-xs px-2 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800"
            >
              <option value="all">Semua</option>
              <option value="active">Belum Selesai</option>
              <option value="done">Selesai</option>
            </select>
          </div>

          {taskError && (
            <div className="mb-3 text-xs text-red-600 bg-red-50 dark:bg-red-900/30 rounded-lg px-3 py-2">
              {taskError}
            </div>
          )}

          {loadingTasks ? (
            <div className="flex items-center justify-center py-8 text-zinc-400 text-sm gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Memuat task...
            </div>
          ) : (
            <div className="space-y-4 overflow-y-auto max-h-[55vh] pr-1">
              {/* Carry over */}
              {selectedDate === today && visibleCarryOver.length > 0 && (
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400 mb-2">
                    Tertunda ({visibleCarryOver.length})
                  </div>
                  <div className="space-y-2">
                    {visibleCarryOver.map((t) =>
                      renderTask(t, dateOnly(t.task_date))
                    )}
                  </div>
                </div>
              )}

              {/* Tasks for selected date */}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">
                  Task {formatDateBadge(selectedDate)} ({visibleTodayTasks.length})
                </div>
                {visibleTodayTasks.length === 0 ? (
                  <div className="text-sm text-zinc-400 py-6 text-center">
                    Belum ada task untuk tanggal ini.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {visibleTodayTasks.map((t) => renderTask(t))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Kolom Kanan: Important Notes */}
        <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-base">Catatan Penting &amp; Query Vault</h2>
            <button
              onClick={() => {
                if (showNoteForm && !editingNoteId) {
                  setShowNoteForm(false);
                  resetNoteForm();
                } else {
                  openNewNoteForm();
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Catatan Baru
            </button>
          </div>

          {/* Note form */}
          {showNoteForm && (
            <form
              onSubmit={handleSaveNote}
              onPaste={handleNotePaste}
              className="mb-4 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 space-y-2"
            >
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Judul catatan"
                className="w-full text-sm px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                required
              />
              <select
                value={noteLabelId}
                onChange={(e) => setNoteLabelId(e.target.value)}
                className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              >
                <option value="">Tanpa label</option>
                {labels.map((label) => (
                  <option key={label.id} value={label.id}>
                    {label.name}
                  </option>
                ))}
              </select>
              <textarea
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Isi catatan atau query SQL... (bisa paste screenshot langsung di sini)"
                rows={4}
                className="w-full text-xs font-mono px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />

              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={noteFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp"
                    multiple
                    className="hidden"
                    onChange={handleNoteImageSelect}
                  />
                  <button
                    type="button"
                    onClick={() => noteFileInputRef.current?.click()}
                    disabled={
                      noteImages.length >= MAX_NOTE_IMAGES ||
                      processingNoteImages
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-600 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                  >
                    {processingNoteImages ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    {processingNoteImages
                      ? "Memproses Gambar..."
                      : "Upload Gambar"}
                  </button>
                  <span className="text-[11px] text-zinc-500">
                    {noteImages.length}/{MAX_NOTE_IMAGES} • maks 2 MB (dikompres
                    otomatis) • atau Ctrl+V
                  </span>
                </div>
                {noteImages.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {noteImages.map((src, idx) => (
                      <div key={idx} className="relative">
                        <img
                          src={src}
                          alt={`Lampiran ${idx + 1}`}
                          className="w-20 h-20 object-cover rounded-lg border border-zinc-200 dark:border-zinc-700"
                        />
                        <button
                          type="button"
                          onClick={() => removeNoteImage(idx)}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-zinc-900 text-white flex items-center justify-center hover:bg-red-600"
                          title="Hapus gambar"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noteIsCode}
                    onChange={(e) => setNoteIsCode(e.target.checked)}
                  />
                  Format Kode / Query
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noteIsPinned}
                    onChange={(e) => setNoteIsPinned(e.target.checked)}
                  />
                  Sematkan di Atas
                </label>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingNote || processingNoteImages}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-50"
                >
                  {savingNote && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  {savingNote
                    ? "Menyimpan..."
                    : editingNoteId
                      ? "Simpan Perubahan"
                      : "Simpan Catatan"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNoteForm(false);
                    resetNoteForm();
                  }}
                  className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-600 text-xs"
                >
                  Batal
                </button>
              </div>
            </form>
          )}

          {/* Search & label chips */}
          <div className="mb-3 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari catatan, label, atau query SQL..."
                className="w-full text-sm pl-9 pr-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex flex-wrap gap-1.5 flex-1">
                <button
                  onClick={() => setLabelFilter("ALL")}
                  className={`px-2.5 py-1 text-xs rounded-full border transition ${
                    labelFilter === "ALL"
                      ? "bg-red-600 text-white border-red-600"
                      : "border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  Semua
                </button>
                {labels.map((label) => {
                  const styles = labelColorClasses(label.color);
                  const active = labelFilter === label.id;
                  return (
                    <button
                      key={label.id}
                      onClick={() => setLabelFilter(label.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-full border transition ${
                        active
                          ? "border-red-500 ring-1 ring-red-500/30"
                          : "border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      } ${styles.chip}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${styles.dot}`} />
                      {label.name}
                    </button>
                  );
                })}
              </div>
              <button
                onClick={() => setShowLabelManager(true)}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-full border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                title="Kelola label"
              >
                <Tag className="w-3.5 h-3.5" /> Kelola Label
              </button>
            </div>
          </div>

          {noteError && (
            <div className="mb-3 text-xs text-red-600 bg-red-50 dark:bg-red-900/30 rounded-lg px-3 py-2">
              {noteError}
            </div>
          )}

          {loadingNotes ? (
            <div className="flex items-center justify-center py-8 text-zinc-400 text-sm gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Memuat catatan...
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="text-sm text-zinc-400 py-8 text-center">
              {notes.length === 0
                ? "Belum ada catatan. Klik 'Catatan Baru' untuk mulai."
                : "Tidak ada catatan yang cocok dengan pencarian."}
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-[55vh] pr-1">
              {filteredNotes.map((note) => {
                const styles = note.label
                  ? labelColorClasses(note.label.color)
                  : null;
                return (
                  <div
                    key={note.id}
                    className={`p-3 rounded-xl border ${
                      note.is_pinned
                        ? "border-amber-300 dark:border-amber-700 bg-amber-50/60 dark:bg-amber-900/10"
                        : "border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {note.is_pinned && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                              <Pin className="w-3 h-3" /> Disematkan
                            </span>
                          )}
                          {note.label ? (
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded ${styles?.chip}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${styles?.dot}`} />
                              {note.label.name}
                            </span>
                          ) : (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300">
                              Tanpa Label
                            </span>
                          )}
                        </div>
                        <h3 className="font-medium text-sm mt-1 break-words">
                          {note.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => copyNote(note)}
                          className="p-1.5 rounded text-zinc-500 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          title="Copy isi catatan"
                        >
                          {copiedId === note.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          onClick={() => togglePin(note)}
                          className={`p-1.5 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
                            note.is_pinned ? "text-amber-600" : "text-zinc-500"
                          }`}
                          title={note.is_pinned ? "Lepas sematan" : "Sematkan di atas"}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => openEditNote(note)}
                          className="p-1.5 rounded text-zinc-500 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          title="Edit catatan"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteNote(note.id)}
                          className="p-1.5 rounded text-zinc-500 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          title="Hapus catatan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {note.is_code ? (
                      <div className="mt-2 relative">
                        <pre className="text-xs font-mono bg-zinc-900 text-zinc-100 rounded-lg p-3 pr-12 overflow-x-auto whitespace-pre-wrap break-words">
                          {note.content}
                        </pre>
                        <button
                          onClick={() => copyNote(note)}
                          className="absolute top-2 right-2 px-2 py-1 text-[10px] rounded bg-zinc-700 hover:bg-zinc-600 text-zinc-100 inline-flex items-center gap-1"
                        >
                          {copiedId === note.id ? (
                            <>
                              <Check className="w-3 h-3" /> Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> Copy
                            </>
                          )}
                        </button>
                      </div>
                    ) : (
                      note.content && (
                        <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-300 whitespace-pre-wrap break-words">
                          {note.content}
                        </p>
                      )
                    )}

                    {note.images && note.images.length > 0 && (
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {note.images.map((src, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setLightboxImage(src)}
                            className="relative group aspect-square rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-700"
                            title="Buka pratinjau"
                          >
                            <img
                              src={src}
                              alt={`Lampiran ${idx + 1} - ${note.title}`}
                              className="w-full h-full object-cover group-hover:scale-105 transition"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <ChatAssistant
        onDataChanged={() => {
          fetchTasks();
          fetchNotes();
          fetchLabels();
        }}
        suggestions={WORKSPACE_SUGGESTIONS}
        subtitle="AI Assistant • Kerja & Timesheet"
      />

      <LabelManagerModal
        open={showLabelManager}
        labels={labels}
        onClose={() => setShowLabelManager(false)}
        onChanged={async () => {
          await Promise.all([fetchLabels(), fetchNotes()]);
        }}
      />

      {lightboxImage && (
        <div
          className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <button
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
            title="Tutup pratinjau"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Pratinjau lampiran"
            className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
