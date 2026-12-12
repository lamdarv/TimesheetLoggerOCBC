"use client";

import React, { useState } from "react";
import { TaskItem } from "./TaskForm";
import {
  CalendarDays,
  Clock,
  Briefcase,
  AlertCircle,
  Pencil,
  Trash2,
  Calendar,
  CheckCircle2,
  Activity,
  HeartPulse,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Filter,
  RotateCcw,
} from "lucide-react";

interface TaskTableProps {
  tasks: TaskItem[];
  loading: boolean;
  onEditTask: (task: TaskItem) => void;
  onDeleteTask: (id: string) => void;
}

export default function TaskTable({ tasks, loading, onEditTask, onDeleteTask }: TaskTableProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<number>(30);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  const toYMD = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const getTaskYMD = (dateVal: string | Date) => {
    if (typeof dateVal === "string") {
      return dateVal.slice(0, 10);
    }
    return toYMD(dateVal);
  };

  const applyPreset = (preset: "current_cycle" | "prev_cycle" | "this_month") => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    if (preset === "current_cycle") {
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
      setCurrentPage(1);
    } else if (preset === "prev_cycle") {
      let sDate: Date;
      let eDate: Date;
      if (now.getDate() >= 21) {
        sDate = new Date(currentYear, currentMonth - 1, 21);
        eDate = new Date(currentYear, currentMonth, 20);
      } else {
        sDate = new Date(currentYear, currentMonth - 2, 21);
        eDate = new Date(currentYear, currentMonth - 1, 20);
      }
      setStartDate(toYMD(sDate));
      setEndDate(toYMD(eDate));
      setCurrentPage(1);
    } else if (preset === "this_month") {
      const sDate = new Date(currentYear, currentMonth, 1);
      const eDate = new Date(currentYear, currentMonth + 1, 0);
      setStartDate(toYMD(sDate));
      setEndDate(toYMD(eDate));
      setCurrentPage(1);
    }
  };

  const resetFilter = () => {
    setStartDate("");
    setEndDate("");
    setCurrentPage(1);
  };

  // Filter tasks based on start & end date
  const filteredTasks = tasks.filter((t) => {
    if (!startDate && !endDate) return true;
    const taskDate = getTaskYMD(t.date);
    if (startDate && taskDate < startDate) return false;
    if (endDate && taskDate > endDate) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setCurrentPage(1);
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

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this task entry?")) return;
    setDeletingId(id);
    await onDeleteTask(id);
    setDeletingId(null);
  };

  // Metrics calculations (based on filtered tasks)
  const totalWorkingHours = filteredTasks
    .filter((t) => t.attendance_status === "Kerja")
    .reduce((acc, t) => acc + (Number(t.total_hours) || 0), 0);

  const workingDays = filteredTasks.filter((t) => t.attendance_status === "Kerja").length;
  const sickDays = filteredTasks.filter((t) => t.attendance_status === "Sakit").length;
  const leaveDays = filteredTasks.filter((t) => t.attendance_status === "Cuti").length;
  const absentDays = filteredTasks.filter((t) => t.attendance_status === "Alfa").length;

  const startIndex = (safeCurrentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentTasks = filteredTasks.slice(startIndex, endIndex);

  const isFilterActive = Boolean(startDate || endDate);

  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (safeCurrentPage <= 4) {
        pages.push(1, 2, 3, 4, 5, "...", totalPages);
      } else if (safeCurrentPage >= totalPages - 3) {
        pages.push(1, "...", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, "...", safeCurrentPage - 1, safeCurrentPage, safeCurrentPage + 1, "...", totalPages);
      }
    }
    return pages;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Kerja":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 className="w-3 h-3" /> Kerja
          </span>
        );
      case "Sakit":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <HeartPulse className="w-3 h-3" /> Sakit
          </span>
        );
      case "Cuti":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            <Calendar className="w-3 h-3" /> Cuti
          </span>
        );
      case "Alfa":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <AlertCircle className="w-3 h-3" /> Alfa
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-zinc-100 text-zinc-700">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Analytics Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Working Days */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-zinc-500 mb-2">
            <span className="text-xs font-medium">Hari Kerja</span>
            <div className="p-1.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 rounded-lg">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">{workingDays}</div>
          <div className="text-xs text-zinc-400 mt-1">
            {isFilterActive ? "Periode Terfilter" : "Status Kehadiran Aktif"}
          </div>
        </div>

        {/* Total Working Hours */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-zinc-500 mb-2">
            <span className="text-xs font-medium">Total Jam Kerja</span>
            <div className="p-1.5 bg-red-50 dark:bg-red-950/60 text-red-600 rounded-lg">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">{totalWorkingHours} <span className="text-sm font-normal text-zinc-400">Jam</span></div>
          <div className="text-xs text-zinc-400 mt-1">
            {isFilterActive ? "Periode Terfilter" : "Dihitung dari log jam"}
          </div>
        </div>

        {/* Sakit & Cuti */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-zinc-500 mb-2">
            <span className="text-xs font-medium">Izin / Sakit / Cuti</span>
            <div className="p-1.5 bg-amber-50 dark:bg-amber-950/60 text-amber-600 rounded-lg">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {sickDays + leaveDays} <span className="text-sm font-normal text-zinc-400">Hari</span>
          </div>
          <div className="text-xs text-zinc-400 mt-1">
            {sickDays} Sakit • {leaveDays} Cuti • {absentDays} Alfa
          </div>
        </div>

        {/* Timesheet Capacity */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between text-zinc-500 mb-2">
            <span className="text-xs font-medium">Slot Excel Timesheet</span>
            <div className="p-1.5 bg-blue-50 dark:bg-blue-950/60 text-blue-600 rounded-lg">
              <CalendarDays className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            {filteredTasks.length} <span className="text-sm font-normal text-zinc-400">/ 31</span>
          </div>
          <div className="text-xs text-zinc-400 mt-1">
            {filteredTasks.length > 31 ? "Melebihi baris Excel (maks 31 baris)" : `${31 - filteredTasks.length} baris tersisa`}
          </div>
        </div>
      </div>

      {/* Main Table Container */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm overflow-hidden">
        {/* Table Header Bar */}
        <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">
                Logged Daily Tasks & Timesheet Entries
              </h3>
              {isFilterActive && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800">
                  Filter Aktif
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500">
              Data akan diinjeksi ke baris 8–38 di file Excel Timesheet
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-500 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 rounded-lg">
              {filteredTasks.length} {isFilterActive ? `dari ${tasks.length}` : ""} Records
            </span>
          </div>
        </div>

        {/* Date Filter Toolbar */}
        <div className="px-6 py-3.5 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/30 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left: Date Inputs */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
            <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300 font-medium">
              <Filter className="w-3.5 h-3.5 text-red-600" />
              <span>Filter Tanggal:</span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs rounded-xl px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 font-medium shadow-2xs"
                title="Tanggal Mulai"
              />
              <span className="text-zinc-400 text-xs font-medium">s/d</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs rounded-xl px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 font-medium shadow-2xs"
                title="Tanggal Selesai"
              />
            </div>

            {isFilterActive && (
              <button
                onClick={resetFilter}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-xl transition font-medium border border-red-200/60 dark:border-red-900/40"
                title="Hapus filter tanggal"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Right: Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500 hidden sm:inline">Pintas:</span>
            <button
              onClick={() => applyPreset("current_cycle")}
              className="px-2.5 py-1 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 rounded-lg text-[11px] transition font-medium shadow-2xs"
              title="Siklus 21 s/d 20 bulan ini"
            >
              Siklus Aktif (21–20)
            </button>
            <button
              onClick={() => applyPreset("prev_cycle")}
              className="px-2.5 py-1 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 rounded-lg text-[11px] transition font-medium shadow-2xs"
              title="Siklus 21 s/d 20 bulan lalu"
            >
              Siklus Lalu (21–20)
            </button>
            <button
              onClick={() => applyPreset("this_month")}
              className="px-2.5 py-1 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 rounded-lg text-[11px] transition font-medium shadow-2xs"
              title="Bulan kalender 1 s/d akhir bulan"
            >
              Bulan Kalender Ini
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-zinc-400 text-sm">Loading task entries...</div>
        ) : tasks.length === 0 ? (
          <div className="py-16 px-4 text-center">
            <div className="inline-flex p-3 bg-zinc-100 dark:bg-zinc-800 text-zinc-400 rounded-2xl mb-3">
              <CalendarDays className="w-6 h-6" />
            </div>
            <h4 className="font-semibold text-zinc-800 dark:text-zinc-200 text-sm">Belum Ada Task Tercatat</h4>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto mt-1">
              Gunakan formulir di atas untuk mencatat aktivitas harian, jam kerja, atau status kehadiran Anda.
            </p>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="py-16 px-4 text-center">
            <div className="inline-flex p-3 bg-red-50 dark:bg-red-950/40 text-red-500 rounded-2xl mb-3">
              <Calendar className="w-6 h-6" />
            </div>
            <h4 className="font-semibold text-zinc-800 dark:text-zinc-200 text-sm">Tidak Ada Task Pada Rentang Tanggal Ini</h4>
            <p className="text-xs text-zinc-500 max-w-md mx-auto mt-1">
              Tidak ada data task yang tercatat dari{" "}
              <strong className="text-zinc-700 dark:text-zinc-300">{startDate ? formatDate(startDate) : "awal"}</strong> s/d{" "}
              <strong className="text-zinc-700 dark:text-zinc-300">{endDate ? formatDate(endDate) : "akhir"}</strong>.
            </p>
            <button
              onClick={resetFilter}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-semibold transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filter Tanggal
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/40 text-zinc-500 dark:text-zinc-400 font-medium text-xs uppercase tracking-wider">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Jam Kerja</th>
                    <th className="py-3 px-4">Total Jam</th>
                    <th className="py-3 px-4">Deskripsi / Remarks</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {currentTasks.map((task, idx) => {
                    const isPresent = task.attendance_status === "Kerja";
                    return (
                      <tr
                        key={task.id}
                        className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition group"
                      >
                        <td className="py-3.5 px-4 text-zinc-400 font-mono text-xs">
                          {startIndex + idx + 1}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          {formatDate(task.date)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {getStatusBadge(task.attendance_status)}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                          {isPresent ? `${task.start_time} - ${task.end_time}` : "-"}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                          {isPresent ? `${task.total_hours} Jam` : "0 Jam"}
                        </td>
                        <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-300 max-w-xs truncate">
                          {task.remarks || "-"}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5 opacity-80 group-hover:opacity-100 transition">
                            <button
                              onClick={() => onEditTask(task)}
                              className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition"
                              title="Edit task"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete(task.id)}
                              disabled={deletingId === task.id}
                              className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition disabled:opacity-50"
                              title="Delete task"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            <div className="px-6 py-3.5 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4 bg-zinc-50/50 dark:bg-zinc-800/20">
              {/* Page size selector & status text */}
              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
                <div className="flex items-center gap-2">
                  <span>Tampilkan:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                    className="bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 font-medium cursor-pointer shadow-2xs"
                  >
                    <option value={5}>5 hari</option>
                    <option value={10}>10 hari</option>
                    <option value={30}>30 hari (default)</option>
                    <option value={50}>50 hari</option>
                  </select>
                  <span>per halaman</span>
                </div>
                <span className="text-zinc-300 dark:text-zinc-700 hidden sm:inline">•</span>
                <span>
                  Menampilkan <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">{filteredTasks.length === 0 ? 0 : startIndex + 1}</strong> – <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">{Math.min(endIndex, filteredTasks.length)}</strong> dari <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">{filteredTasks.length}</strong> data{isFilterActive && tasks.length !== filteredTasks.length ? ` (total: ${tasks.length})` : ""}
                </span>
              </div>

              {/* Navigation pagination buttons */}
              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  {/* First Page */}
                  <button
                    onClick={() => setCurrentPage(1)}
                    disabled={safeCurrentPage === 1}
                    className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/60 rounded-lg transition disabled:opacity-30 disabled:pointer-events-none"
                    title="Halaman Pertama"
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>

                  {/* Previous Page */}
                  <button
                    onClick={() => setCurrentPage((prev) => Math.max(1, Math.min(prev, totalPages) - 1))}
                    disabled={safeCurrentPage === 1}
                    className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/60 rounded-lg transition disabled:opacity-30 disabled:pointer-events-none"
                    title="Halaman Sebelumnya"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  {/* Page Numbers */}
                  <div className="flex items-center gap-1 mx-1">
                    {getPageNumbers().map((page, index) => {
                      if (page === "...") {
                        return (
                          <span
                            key={`ellipsis-${index}`}
                            className="px-1.5 py-1 text-xs text-zinc-400 dark:text-zinc-500 select-none"
                          >
                            …
                          </span>
                        );
                      }
                      const pageNum = page as number;
                      const isActive = pageNum === safeCurrentPage;
                      return (
                        <button
                          key={pageNum}
                          onClick={() => setCurrentPage(pageNum)}
                          className={`min-w-8 h-8 px-2 text-xs font-medium rounded-lg transition flex items-center justify-center ${
                            isActive
                              ? "bg-red-600 text-white shadow-2xs font-semibold shadow-red-600/30"
                              : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/60"
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}
                  </div>

                  {/* Next Page */}
                  <button
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, Math.min(prev, totalPages) + 1))}
                    disabled={safeCurrentPage === totalPages}
                    className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/60 rounded-lg transition disabled:opacity-30 disabled:pointer-events-none"
                    title="Halaman Selanjutnya"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  {/* Last Page */}
                  <button
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={safeCurrentPage === totalPages}
                    className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/60 rounded-lg transition disabled:opacity-30 disabled:pointer-events-none"
                    title="Halaman Terakhir"
                  >
                    <ChevronsRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
