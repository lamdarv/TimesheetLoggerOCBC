"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import ChatAssistant from "@/components/ChatAssistant";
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
  category: "QUERY" | "BOSS_NOTE" | "TESTING" | "GENERAL";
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

const CATEGORY_LABEL: Record<ImportantNote["category"], string> = {
  QUERY: "SQL Query",
  BOSS_NOTE: "Arahan Atasan",
  TESTING: "UAT / Testing",
  GENERAL: "Lainnya",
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
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | ImportantNote["category"]>("ALL");
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteCategory, setNoteCategory] = useState<ImportantNote["category"]>("GENERAL");
  const [noteIsCode, setNoteIsCode] = useState(false);
  const [noteIsPinned, setNoteIsPinned] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  useEffect(() => {
    fetchTasks();
    fetchNotes();
  }, [fetchTasks, fetchNotes]);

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
      const res = await fetch("/api/daily-tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...payload }),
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
      const res = await fetch(`/api/daily-tasks?id=${encodeURIComponent(id)}`, {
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
    setNoteCategory("GENERAL");
    setNoteIsCode(false);
    setNoteIsPinned(false);
  };

  const openNewNoteForm = () => {
    resetNoteForm();
    setShowNoteForm(true);
  };

  const openEditNote = (note: ImportantNote) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNoteCategory(note.category);
    setNoteIsCode(note.is_code);
    setNoteIsPinned(note.is_pinned);
    setShowNoteForm(true);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = noteTitle.trim();
    if (!title) return;
    setNoteError(null);
    try {
      const isEdit = Boolean(editingNoteId);
      const res = await fetch("/api/notes", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: editingNoteId } : {}),
          title,
          content: noteContent,
          category: noteCategory,
          is_code: noteIsCode,
          is_pinned: noteIsPinned,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal menyimpan catatan");
      setShowNoteForm(false);
      resetNoteForm();
      await fetchNotes();
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : "Gagal menyimpan catatan");
    }
  };

  const deleteNote = async (id: string) => {
    if (!confirm("Hapus catatan ini?")) return;
    setNoteError(null);
    try {
      const res = await fetch(`/api/notes?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal menghapus catatan");
      setNotes((prev) => prev.filter((n) => n.id !== id));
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
    fetch("/api/notes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: note.id, is_pinned: !note.is_pinned }),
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
      .filter((n) => categoryFilter === "ALL" || n.category === categoryFilter)
      .filter(
        (n) =>
          !q ||
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      });
  }, [notes, search, categoryFilter]);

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
                value={noteCategory}
                onChange={(e) =>
                  setNoteCategory(e.target.value as ImportantNote["category"])
                }
                className="w-full text-xs px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              >
                <option value="GENERAL">Lainnya</option>
                <option value="QUERY">SQL Query</option>
                <option value="BOSS_NOTE">Arahan Atasan</option>
                <option value="TESTING">UAT / Testing</option>
              </select>
              <textarea
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Isi catatan atau query SQL..."
                rows={4}
                className="w-full text-xs font-mono px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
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
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
                >
                  {editingNoteId ? "Simpan Perubahan" : "Simpan Catatan"}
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

          {/* Search & category chips */}
          <div className="mb-3 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari catatan atau query SQL..."
                className="w-full text-sm pl-9 pr-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["ALL", "Semua"],
                  ["QUERY", "SQL Query"],
                  ["BOSS_NOTE", "Arahan Atasan"],
                  ["TESTING", "UAT / Testing"],
                  ["GENERAL", "Lainnya"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  onClick={() => setCategoryFilter(val)}
                  className={`px-2.5 py-1 text-xs rounded-full border transition ${
                    categoryFilter === val
                      ? "bg-red-600 text-white border-red-600"
                      : "border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  {label}
                </button>
              ))}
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
                const isCode = note.is_code || note.category === "QUERY";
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
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300">
                            {CATEGORY_LABEL[note.category] || note.category}
                          </span>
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

                    {isCode ? (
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
        }}
        suggestions={WORKSPACE_SUGGESTIONS}
        subtitle="AI Assistant • Kerja & Timesheet"
      />
    </div>
  );
}
