"use client";

import React, { useState } from "react";
import { Check, Loader2, Pencil, Plus, Tag, Trash2, X } from "lucide-react";

export interface NoteLabel {
  id: string;
  user_id: string;
  name: string;
  color: string;
  is_default: boolean;
  note_count?: number;
  created_at: string;
  updated_at: string;
}

export const LABEL_COLORS = [
  "blue",
  "amber",
  "emerald",
  "rose",
  "violet",
  "slate",
] as const;

export const LABEL_COLOR_CLASSES: Record<
  string,
  { chip: string; dot: string; solid: string }
> = {
  blue: {
    chip: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
    dot: "bg-blue-500",
    solid: "bg-blue-600",
  },
  amber: {
    chip: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    dot: "bg-amber-500",
    solid: "bg-amber-500",
  },
  emerald: {
    chip: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
    dot: "bg-emerald-500",
    solid: "bg-emerald-600",
  },
  rose: {
    chip: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
    dot: "bg-rose-500",
    solid: "bg-rose-600",
  },
  violet: {
    chip: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
    dot: "bg-violet-500",
    solid: "bg-violet-600",
  },
  slate: {
    chip: "bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200",
    dot: "bg-zinc-500",
    solid: "bg-zinc-600",
  },
};

export function labelColorClasses(color: string) {
  return LABEL_COLOR_CLASSES[color] || LABEL_COLOR_CLASSES.slate;
}

interface LabelManagerModalProps {
  open: boolean;
  labels: NoteLabel[];
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}

export default function LabelManagerModal({
  open,
  labels,
  onClose,
  onChanged,
}: LabelManagerModalProps) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>("blue");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const resetForm = () => {
    setName("");
    setColor("blue");
    setEditingId(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        editingId ? `/api/note-labels/${editingId}` : "/api/note-labels",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed, color }),
        }
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal menyimpan label");
      resetForm();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan label");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (label: NoteLabel) => {
    setEditingId(label.id);
    setName(label.name);
    setColor(label.color);
    setError(null);
  };

  const handleDelete = async (label: NoteLabel) => {
    const count = label.note_count || 0;
    const message =
      count > 0
        ? `Hapus label "${label.name}"? ${count} catatan akan menjadi tanpa label (tidak ikut terhapus).`
        : `Hapus label "${label.name}"?`;
    if (!confirm(message)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/note-labels/${label.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Gagal menghapus label");
      if (editingId === label.id) resetForm();
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus label");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 sticky top-0 bg-white dark:bg-zinc-900 z-10">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-red-600" />
            <div>
              <div className="font-semibold text-sm">Kelola Label</div>
              <div className="text-[11px] text-zinc-500">
                Kategori kustom untuk catatan &amp; query vault
              </div>
            </div>
          </div>
          <button
            onClick={() => {
              resetForm();
              onClose();
            }}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-2">
            <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              {editingId ? "Ubah label" : "Label baru"}
            </div>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama label (misal: SQL Query)"
              maxLength={40}
              className="w-full text-sm px-3 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-500"
              required
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {LABEL_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  title={c}
                  className={`w-7 h-7 rounded-full ${LABEL_COLOR_CLASSES[c].solid} ${
                    color === c
                      ? "ring-2 ring-offset-2 ring-zinc-900 dark:ring-zinc-100 dark:ring-offset-zinc-900"
                      : "opacity-70 hover:opacity-100"
                  }`}
                >
                  {color === c && <Check className="w-3.5 h-3.5 text-white mx-auto" />}
                </button>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={busy || !name.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-semibold"
              >
                {busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : editingId ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                {editingId ? "Simpan Perubahan" : "Tambah Label"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-600 text-xs"
                >
                  Batal
                </button>
              )}
            </div>
          </form>

          {error && (
            <div className="text-xs text-red-600 bg-red-50 dark:bg-red-900/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              Daftar label ({labels.length})
            </div>
            {labels.length === 0 ? (
              <div className="text-xs text-zinc-400 py-3">
                Belum ada label. Tambahkan label pertama di atas.
              </div>
            ) : (
              <ul className="space-y-2">
                {labels.map((label) => {
                  const styles = labelColorClasses(label.color);
                  return (
                    <li
                      key={label.id}
                      className="flex items-center gap-2 p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40"
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${styles.dot}`} />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">
                          {label.name}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {label.note_count || 0} catatan
                          {label.is_default ? " • label bawaan" : ""}
                        </div>
                      </div>
                      <button
                        onClick={() => startEdit(label)}
                        className="p-1.5 rounded text-zinc-500 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        title="Ubah label"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(label)}
                        className="p-1.5 rounded text-zinc-500 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        title="Hapus label"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
