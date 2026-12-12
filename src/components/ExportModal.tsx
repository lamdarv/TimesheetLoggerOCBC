"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  FileSpreadsheet,
  Calendar,
  Download,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
} from "lucide-react";
import { TaskItem } from "./TaskForm";

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: TaskItem[];
  consultantName?: string;
}

export default function ExportModal({
  isOpen,
  onClose,
  tasks,
  consultantName = "Lamda Richo Vanjaya Sumaryadi",
}: ExportModalProps) {
  const indonesianMonths = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  // Helper to format local Date object to YYYY-MM-DD without UTC timezone shift
  const toYMD = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  // Helper to extract YYYY-MM-DD from task.date string or Date object
  const getTaskYMD = (dateVal: string | Date) => {
    if (typeof dateVal === "string") {
      return dateVal.slice(0, 10);
    }
    return toYMD(dateVal);
  };

  // Default initial range: 21st of last month to 20th of this month (Standard OCBC Cutoff)
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [periodTitle, setPeriodTitle] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize dates safely in useEffect
  useEffect(() => {
    if (isOpen) {
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth(); // 0-indexed

      // Default: 21 September 2026 - 20 Oktober 2026 (or current 21st - 20th cycle)
      // If current day is >= 21, cutoff is 21 this month to 20 next month
      // If current day < 21, cutoff is 21 last month to 20 this month
      let sDate: Date;
      let eDate: Date;

      if (now.getDate() >= 21) {
        sDate = new Date(currentYear, currentMonth, 21);
        eDate = new Date(currentYear, currentMonth + 1, 20);
      } else {
        sDate = new Date(currentYear, currentMonth - 1, 21);
        eDate = new Date(currentYear, currentMonth, 20);
      }

      const sStr = toYMD(sDate);
      const eStr = toYMD(eDate);
      setStartDate(sStr);
      setEndDate(eStr);
      updatePeriodTitle(sDate, eDate);
      setError(null);
    }
  }, [isOpen]);

  const updatePeriodTitle = (s: Date, e: Date, customPrefix?: string) => {
    const formatted = `${s.getDate()} ${indonesianMonths[s.getMonth()]} ${s.getFullYear()} - ${e.getDate()} ${indonesianMonths[e.getMonth()]} ${e.getFullYear()}`;
    setPeriodTitle(customPrefix ? `${customPrefix} (${formatted})` : formatted);
  };

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    if (val && endDate) {
      const [sy, sm, sd] = val.split("-").map(Number);
      const [ey, em, ed] = endDate.split("-").map(Number);
      updatePeriodTitle(new Date(sy, sm - 1, sd), new Date(ey, em - 1, ed));
    }
  };

  const handleEndDateChange = (val: string) => {
    setEndDate(val);
    if (startDate && val) {
      const [sy, sm, sd] = startDate.split("-").map(Number);
      const [ey, em, ed] = val.split("-").map(Number);
      updatePeriodTitle(new Date(sy, sm - 1, sd), new Date(ey, em - 1, ed));
    }
  };

  // Preset Handlers
  const applyPresetCutoff = () => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    let sDate: Date;
    let eDate: Date;
    if (now.getDate() >= 21) {
      sDate = new Date(currentYear, currentMonth, 21);
      eDate = new Date(currentYear, currentMonth + 1, 20);
    } else {
      sDate = new Date(currentYear, currentMonth - 1, 21);
      eDate = new Date(currentYear, currentMonth, 20);
    }

    setStartDate(toYMD(sDate));
    setEndDate(toYMD(eDate));
    updatePeriodTitle(sDate, eDate, "Periode 1");
  };

  const applyPresetThisMonth = () => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    setStartDate(toYMD(firstDay));
    setEndDate(toYMD(lastDay));
    updatePeriodTitle(firstDay, lastDay);
  };

  const applyPresetAllTasks = () => {
    if (tasks.length === 0) return;
    const sorted = [...tasks].sort((a, b) => {
      const da = getTaskYMD(a.date);
      const db = getTaskYMD(b.date);
      return da.localeCompare(db);
    });
    const sStr = getTaskYMD(sorted[0].date);
    const eStr = getTaskYMD(sorted[sorted.length - 1].date);
    const [sy, sm, sd] = sStr.split("-").map(Number);
    const [ey, em, ed] = eStr.split("-").map(Number);

    setStartDate(sStr);
    setEndDate(eStr);
    updatePeriodTitle(new Date(sy, sm - 1, sd), new Date(ey, em - 1, ed));
  };

  // Count how many tasks match current date range
  const matchingTasks = tasks.filter((t) => {
    if (!startDate || !endDate) return false;
    const tDate = getTaskYMD(t.date);
    return tDate >= startDate && tDate <= endDate;
  });

  const handleDownload = async () => {
    if (!startDate || !endDate) {
      setError("Silakan pilih Tanggal Mulai dan Tanggal Selesai.");
      return;
    }

    if (new Date(startDate) > new Date(endDate)) {
      setError("Tanggal Mulai tidak boleh lebih besar dari Tanggal Selesai.");
      return;
    }

    setIsExporting(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        startDate,
        endDate,
        period: periodTitle,
      });

      const res = await fetch(`/api/export?${params.toString()}`);
      if (!res.ok) {
        const errorJson = await res.json().catch(() => null);
        throw new Error(errorJson?.error || "Gagal mengunduh Excel Timesheet");
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName = consultantName.replace(/\s+/g, "_");
      a.download = `Timesheet_${safeName}_${startDate}_sd_${endDate}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal mengunduh file";
      setError(msg);
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/40">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 rounded-2xl">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-base">
                Export Timesheet Format 79
              </h3>
              <p className="text-xs text-zinc-500">Pilih rentang periode tanggal untuk laporan</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Quick Presets */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
              Pilihan Cepat Periode
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={applyPresetCutoff}
                className="py-2 px-2.5 text-xs font-medium rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 transition text-center"
              >
                Cutoff 21 - 20
              </button>
              <button
                type="button"
                onClick={applyPresetThisMonth}
                className="py-2 px-2.5 text-xs font-medium rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 transition text-center"
              >
                Bulan Ini (1-Akhir)
              </button>
              <button
                type="button"
                onClick={applyPresetAllTasks}
                className="py-2 px-2.5 text-xs font-medium rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 transition text-center"
              >
                Semua Task
              </button>
            </div>
          </div>

          {/* Date Pickers Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tanggal Mulai (Start)
              </label>
              <div className="relative">
                <input
                  type="date"
                  required
                  suppressHydrationWarning
                  value={startDate}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-300 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Tanggal Selesai (End)
              </label>
              <div className="relative">
                <input
                  type="date"
                  required
                  suppressHydrationWarning
                  value={endDate}
                  onChange={(e) => handleEndDateChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-300 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
          </div>

          {/* Periode Header Text (Written to Cell B4 in Excel) */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Teks Header Periode (Akan ditulis ke Cell B4 Excel)
            </label>
            <input
              type="text"
              value={periodTitle}
              onChange={(e) => setPeriodTitle(e.target.value)}
              placeholder="e.g. 21 September 2026 - 20 Oktober 2026"
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-300 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-zinc-900 dark:text-zinc-100"
            />
            <p className="text-[11px] text-zinc-400 mt-1">
              Dapat disesuaikan jika atasan meminta label khusus seperti:{" "}
              <span className="italic">Periode 1 (21 September 2026 - 20 Oktober 2026)</span>
            </p>
          </div>

          {/* Live Task Match Counter */}
          <div className="bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>
                Ditemukan <strong className="text-zinc-900 dark:text-zinc-100 font-bold">{matchingTasks.length} task</strong> dalam rentang ini
              </span>
            </div>
            <div className="text-[11px] text-zinc-400 font-medium">
              Slot Baris: 8–38 ({matchingTasks.length > 31 ? "Melebihi 31" : `${matchingTasks.length}/31 baris`})
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-3 bg-zinc-50/50 dark:bg-zinc-800/30">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={isExporting}
            className="px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 rounded-xl shadow-md shadow-red-600/25 transition flex items-center gap-2 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{isExporting ? "Mengunduh Excel..." : "Download Format 79 (.xlsx)"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
