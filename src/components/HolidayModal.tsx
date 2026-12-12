"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Calendar,
  RefreshCw,
  Plus,
  Trash2,
  CalendarDays,
  CheckCircle,
  AlertCircle,
  Sparkles,
} from "lucide-react";

export interface HolidayItem {
  id: string;
  date: string;
  name: string;
  type: string;
  description?: string | null;
}

interface HolidayModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function HolidayModal({ isOpen, onClose }: HolidayModalProps) {
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // New holiday input state
  const [newDate, setNewDate] = useState("");
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<"custom" | "national">("custom");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchHolidays = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/holidays?year=2026");
      const json = await res.json();
      if (json.success) {
        setHolidays(json.data || []);
      }
    } catch (err) {
      console.error("Failed to load holidays:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchHolidays();
      setError(null);
      setSuccess(null);
    }
  }, [isOpen]);

  const handleSyncNational = async () => {
    setSyncing(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync", year: "2026" }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess(data.message || "Berhasil sinkronisasi Hari Libur Nasional!");
        fetchHolidays();
      } else {
        setError(data.error || "Gagal sinkronisasi");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal sinkronisasi");
    } finally {
      setSyncing(false);
    }
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDate || !newName) {
      setError("Tanggal dan Nama Hari Libur harus diisi.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: newDate,
          name: newName,
          type: newType,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess("Hari libur berhasil ditambahkan!");
        setNewDate("");
        setNewName("");
        fetchHolidays();
      } else {
        setError(data.error || "Gagal menambahkan hari libur");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Hapus hari libur ini?")) return;
    try {
      const res = await fetch(`/api/holidays?id=${id}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        setHolidays((prev) => prev.filter((h) => h.id !== id));
      }
    } catch (err) {
      console.error("Failed to delete holiday:", err);
    }
  };

  const indonesianMonths = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return `${d.getDate()} ${indonesianMonths[d.getMonth()]} ${d.getFullYear()}`;
    } catch {
      return dateStr;
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 rounded-2xl">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-base">
                Kelola Hari Libur & Kalender
              </h3>
              <p className="text-xs text-zinc-500">
                Atur hari libur nasional & cuti internal untuk Timesheet Excel
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* Sync Box Banner */}
          <div className="bg-gradient-to-r from-red-50 to-orange-50 dark:from-red-950/20 dark:to-orange-950/20 border border-red-200/80 dark:border-red-900/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold text-red-900 dark:text-red-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-red-600" /> Sinkronisasi Otomatis
              </h4>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                Tarik data SKB 3 Menteri (Hari Libur Nasional & Cuti Bersama) secara otomatis
              </p>
            </div>
            <button
              type="button"
              onClick={handleSyncNational}
              disabled={syncing}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl shadow-sm transition flex items-center gap-2 shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Sinkronisasi..." : "Sync Libur Nasional"}</span>
            </button>
          </div>

          {/* Add Custom Holiday Form */}
          <form onSubmit={handleAddCustom} className="bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-red-600" /> Tambah Hari Libur Custom / Khusus
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Tanggal
                </label>
                <input
                  type="date"
                  required
                  suppressHydrationWarning
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Keterangan / Nama Libur
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Cuti Bersama OCBC / Libur Bank"
                  className="w-full px-3 py-1.5 text-xs bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Tipe Libur
                </label>
                <div className="flex gap-2">
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as any)}
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-zinc-900 dark:text-zinc-100"
                  >
                    <option value="custom">Libur Custom / Internal</option>
                    <option value="national">Libur Nasional</option>
                  </select>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold rounded-xl shrink-0 transition"
                  >
                    Tambah
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Holiday List Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              <span>Daftar Hari Libur Terdaftar ({holidays.length})</span>
              <span className="text-[11px] font-normal text-zinc-400">Sabtu & Minggu otomatis terhitung libur</span>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-zinc-400">Memuat data hari libur...</div>
            ) : holidays.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-zinc-200 dark:border-zinc-800 rounded-2xl">
                <CalendarDays className="w-6 h-6 text-zinc-400 mx-auto mb-2" />
                <p className="text-xs text-zinc-500">Belum ada hari libur tersimpan.</p>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Klik tombol <strong>Sync Libur Nasional</strong> di atas untuk memuat otomatis.
                </p>
              </div>
            ) : (
              <div className="border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden max-h-60 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 dark:bg-zinc-800/60 text-zinc-500 border-b border-zinc-200 dark:border-zinc-800 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Tanggal</th>
                      <th className="py-2 px-3">Nama Libur</th>
                      <th className="py-2 px-3">Tipe</th>
                      <th className="py-2 px-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {holidays.map((h) => (
                      <tr key={h.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30">
                        <td className="py-2 px-3 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          {formatDate(h.date)}
                        </td>
                        <td className="py-2 px-3 text-zinc-700 dark:text-zinc-300">
                          {h.name}
                        </td>
                        <td className="py-2 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              h.type === "national"
                                ? "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400"
                                : "bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400"
                            }`}
                          >
                            {h.type === "national" ? "Nasional" : "Custom"}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(h.id)}
                            className="p-1 text-zinc-400 hover:text-red-600 transition"
                            title="Hapus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end bg-zinc-50/50 dark:bg-zinc-800/30 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 rounded-xl transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
