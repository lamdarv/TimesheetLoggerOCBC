"use client";

import React, { useState, useEffect } from "react";
import { PlusCircle, Clock, Calendar, CheckCircle, FileText, X } from "lucide-react";

export interface TaskItem {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  total_hours: number;
  remarks: string;
  attendance_status: string;
}

interface TaskFormProps {
  onTaskSaved: () => void;
  editingTask: TaskItem | null;
  onCancelEdit: () => void;
}

export default function TaskForm({ onTaskSaved, editingTask, onCancelEdit }: TaskFormProps) {
  const [date, setDate] = useState("");
  const [attendanceStatus, setAttendanceStatus] = useState<"Kerja" | "Sakit" | "Cuti" | "Alfa">("Kerja");
  const [startTime, setStartTime] = useState("08:30");
  const [endTime, setEndTime] = useState("17:30");
  const [totalHours, setTotalHours] = useState<string>("8");
  const [remarks, setRemarks] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto calculate hours when start_time or end_time changes for "Kerja"
  const calculateDuration = (start: string, end: string) => {
    if (!start || !end) return "0";
    const [h1, m1] = start.split(":").map(Number);
    const [h2, m2] = end.split(":").map(Number);
    if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return "0";

    const totalMinutes = h2 * 60 + m2 - (h1 * 60 + m1);
    if (totalMinutes <= 0) return "0";

    // Deduct 1 hour lunch break if shift is >= 5 hours
    const netMinutes = totalMinutes >= 300 ? totalMinutes - 60 : totalMinutes;
    const hours = netMinutes / 60;
    return (Math.round(hours * 10) / 10).toString();
  };

  useEffect(() => {
    if (editingTask) {
      const formattedDate = new Date(editingTask.date).toISOString().split("T")[0];
      setDate(formattedDate);
      setAttendanceStatus((editingTask.attendance_status as "Kerja" | "Sakit" | "Cuti" | "Alfa") || "Kerja");
      setStartTime(editingTask.start_time || "08:30");
      setEndTime(editingTask.end_time || "17:30");
      setTotalHours(editingTask.total_hours?.toString() || "8");
      setRemarks(editingTask.remarks || "");
    } else {
      // Reset form
      const today = new Date().toISOString().split("T")[0];
      setDate(today);
      setAttendanceStatus("Kerja");
      setStartTime("08:30");
      setEndTime("17:30");
      setTotalHours("8");
      setRemarks("");
    }
  }, [editingTask]);

  const handleStartTimeChange = (val: string) => {
    setStartTime(val);
    if (attendanceStatus === "Kerja") {
      setTotalHours(calculateDuration(val, endTime));
    }
  };

  const handleEndTimeChange = (val: string) => {
    setEndTime(val);
    if (attendanceStatus === "Kerja") {
      setTotalHours(calculateDuration(startTime, val));
    }
  };

  const handleStatusChange = (status: "Kerja" | "Sakit" | "Cuti" | "Alfa") => {
    setAttendanceStatus(status);
    if (status !== "Kerja") {
      setTotalHours("0");
    } else {
      setTotalHours(calculateDuration(startTime, endTime));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const payload = {
      date,
      start_time: attendanceStatus === "Kerja" ? startTime : "",
      end_time: attendanceStatus === "Kerja" ? endTime : "",
      total_hours: parseFloat(totalHours) || 0,
      remarks: attendanceStatus === "Kerja" ? remarks : attendanceStatus,
      attendance_status: attendanceStatus,
    };

    try {
      const url = editingTask ? `/api/tasks/${editingTask.id}` : "/api/tasks";
      const method = editingTask ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        if (!editingTask) {
          // Clear remarks for next task, increment date or keep
          setRemarks("");
        } else {
          onCancelEdit();
        }
        onTaskSaved();
      } else {
        setError(data.error || "Failed to save task");
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "Error saving task";
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm">
      <div className="flex items-center justify-between pb-4 mb-5 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 rounded-xl">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {editingTask ? "Edit Task Log" : "Log Daily Task & Attendance"}
            </h2>
            <p className="text-xs text-zinc-500">Record working hours and activities for OCBC</p>
          </div>
        </div>
        {editingTask && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="text-xs flex items-center gap-1 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5 rounded-lg transition"
          >
            <X className="w-3.5 h-3.5" /> Cancel Edit
          </button>
        )}
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-xl text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Attendance Status Pill Selectors */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
            Attendance Status
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: "Kerja", label: "Kerja (Present)", color: "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300" },
              { id: "Sakit", label: "Sakit (Sick)", color: "border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300" },
              { id: "Cuti", label: "Cuti (Leave)", color: "border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300" },
              { id: "Alfa", label: "Alfa (Absent)", color: "border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300" },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => handleStatusChange(st.id as any)}
                className={`py-2 px-3 text-xs font-medium rounded-xl border text-center transition flex items-center justify-center gap-1.5 ${
                  attendanceStatus === st.id
                    ? `${st.color} font-semibold ring-1 ring-current`
                    : "border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                }`}
              >
                {attendanceStatus === st.id && <CheckCircle className="w-3.5 h-3.5 shrink-0" />}
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Date and Hours Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Date */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Date
            </label>
            <div className="relative">
              <input
                type="date"
                required
                suppressHydrationWarning
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          {/* Start Time */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Start Hour
            </label>
            <input
              type="time"
              suppressHydrationWarning
              disabled={attendanceStatus !== "Kerja"}
              value={startTime}
              onChange={(e) => handleStartTimeChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-zinc-900 dark:text-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed"
            />
          </div>

          {/* End Time */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              End Hour
            </label>
            <input
              type="time"
              suppressHydrationWarning
              disabled={attendanceStatus !== "Kerja"}
              value={endTime}
              onChange={(e) => handleEndTimeChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-zinc-900 dark:text-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed"
            />
          </div>

          {/* Total Hours */}
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
              Total Hours
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="24"
              suppressHydrationWarning
              value={totalHours}
              onChange={(e) => setTotalHours(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-zinc-900 dark:text-zinc-100 font-semibold"
            />
          </div>
        </div>

        {/* Remarks / Task Description */}
        <div>
          <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
            Task Description / Remarks (Deskripsi Task di OCBC)
          </label>
          <textarea
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder={
              attendanceStatus === "Kerja"
                ? "Contoh: SIT Testing feature transfer BI-FAST, review Jira tickets, standup meeting"
                : `Keterangan status: ${attendanceStatus}`
            }
            className="w-full px-3.5 py-2.5 text-sm bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none text-zinc-900 dark:text-zinc-100 resize-none"
          />
        </div>

        {/* Submit Button */}
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-medium text-sm rounded-xl shadow-md shadow-red-600/20 disabled:opacity-50 transition flex items-center gap-2"
          >
            <PlusCircle className="w-4 h-4" />
            {loading ? "Saving..." : editingTask ? "Update Task" : "Add Task to Timesheet"}
          </button>
        </div>
      </form>
    </div>
  );
}
