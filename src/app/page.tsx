"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import TaskForm, { TaskItem } from "@/components/TaskForm";
import TaskTable from "@/components/TaskTable";
import SettingsModal from "@/components/SettingsModal";
import ExportModal from "@/components/ExportModal";
import HolidayModal from "@/components/HolidayModal";
import UserManagementModal from "@/components/UserManagementModal";
import ChatAssistant from "@/components/ChatAssistant";
import {
  Download,
  Settings as SettingsIcon,
  CheckCircle,
  AlertTriangle,
  Building2,
  FileSpreadsheet,
  User,
  Sparkles,
  Calendar,
  Users,
  LogOut,
  Shield,
  Folder,
} from "lucide-react";

interface SettingsData {
  consultant_name: string;
  position: string;
  signature_image_path: string | null;
}

interface AuthUser {
  id: string;
  username: string;
  role: "ADMIN" | "USER";
}

export default function Home() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isHolidayOpen, setIsHolidayOpen] = useState(false);
  const [isUsersOpen, setIsUsersOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchTasks = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/tasks");
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const json = await res.json();
      if (json.success) {
        setTasks(json.data || []);
      }
    } catch (err) {
      console.error("Error fetching tasks:", err);
      showToast("Gagal memuat data task", "error");
    } finally {
      setLoading(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch("/api/settings");
      const json = await res.json();
      if (json.success && json.data) {
        setSettings(json.data);
      }
    } catch (err) {
      console.error("Error fetching settings:", err);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const initLoad = async () => {
      try {
        const [meRes, tasksRes, settingsRes] = await Promise.all([
          fetch("/api/auth/me"),
          fetch("/api/tasks"),
          fetch("/api/settings"),
        ]);

        if (cancelled) return;

        if (meRes.status === 401 || tasksRes.status === 401) {
          router.push("/login");
          return;
        }

        const [meJson, tasksJson, settingsJson] = await Promise.all([
          meRes.json(),
          tasksRes.json(),
          settingsRes.json(),
        ]);

        if (cancelled) return;

        if (meJson.success && meJson.data) setCurrentUser(meJson.data);
        if (tasksJson.success) setTasks(tasksJson.data || []);
        if (settingsJson.success && settingsJson.data) setSettings(settingsJson.data);
      } catch (err) {
        console.error("Error initializing page:", err);
        if (!cancelled) showToast("Gagal memuat data", "error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void initLoad();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  };

  const handleDeleteTask = async (id: string) => {
    try {
      const res = await fetch(`/api/tasks?id=${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        setTasks((prev) => prev.filter((t) => t.id !== id));
        showToast("Task berhasil dihapus");
      } else {
        showToast(data.error || "Gagal menghapus task", "error");
      }
    } catch (err) {
      console.error("Delete task error:", err);
      showToast("Terjadi kesalahan saat menghapus", "error");
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50/70 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col font-sans">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 animate-in fade-in slide-in-from-top-3 duration-200">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl text-sm font-medium border ${
              toast.type === "success"
                ? "bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-zinc-700"
                : "bg-red-600 text-white border-red-700"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-white shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* Navigation Header */}
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          {/* Logo & Title */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center p-1.5 shadow-sm shrink-0">
              <img
                src="/ocbc_logo.svg"
                alt="OCBC Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-base sm:text-lg tracking-tight text-zinc-900 dark:text-zinc-100">
                  OCBC Timesheet Logger
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800">
                  Template 79
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-zinc-500">
                Log tasks & generate official formatted monthly timesheet
              </p>
            </div>
          </div>

          {/* Action Header Buttons */}
          <div className="flex items-center gap-2">
            {/* Admin User Management Trigger */}
            {currentUser?.role === "ADMIN" && (
              <button
                onClick={() => setIsUsersOpen(true)}
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-xl transition"
                title="Kelola Akun Pengguna"
              >
                <Users className="w-4 h-4 text-red-500" />
                <span className="hidden sm:inline">Kelola User</span>
              </button>
            )}

            {/* Holiday Management Trigger */}
            <button
              onClick={() => setIsHolidayOpen(true)}
              className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-xl transition"
              title="Kelola Hari Libur & Kalender"
            >
              <Calendar className="w-4 h-4 text-red-500" />
              <span className="hidden sm:inline">Hari Libur</span>
            </button>

            {/* Settings Trigger */}
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-xl transition"
              title="Configure Consultant Name & Signature"
            >
              <SettingsIcon className="w-4 h-4 text-zinc-500" />
              <span className="hidden sm:inline">Settings & TTD</span>
            </button>

            {/* Export Button */}
            <button
              onClick={() => setIsExportOpen(true)}
              className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 active:scale-95 rounded-xl shadow-md shadow-red-600/25 transition"
              title="Export to Excel"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span className="hidden sm:inline">Export to Excel</span>
            </button>

            {/* Workspace Trigger */}
            <button
              onClick={() => router.push("/workspace")}
              className="flex items-center gap-2 px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-xl transition"
              title="Task & Notes Workspace"
            >
              <Folder className="w-4 h-4" />
              <span className="hidden sm:inline">Workspace</span>
            </button>

            {/* Logout Button */}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-400 bg-zinc-100 dark:bg-zinc-800 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition"
              title="Keluar dari akun"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Profile Card Banner */}
        <div className="bg-gradient-to-r from-red-600 via-rose-600 to-zinc-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
          <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.15)_0,transparent_70%)] pointer-events-none" />
          
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-medium text-red-100">
                  <Sparkles className="w-3.5 h-3.5" /> Active Consultant Profile
                </div>
                {currentUser && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/25 border border-white/15 text-xs font-medium text-white">
                    {currentUser.role === "ADMIN" ? (
                      <Shield className="w-3 h-3 text-amber-300" />
                    ) : (
                      <User className="w-3 h-3 text-red-200" />
                    )}
                    <span>@{currentUser.username}</span>
                    <span className="text-[10px] px-1.5 py-0.2 bg-white/15 rounded font-semibold">
                      {currentUser.role}
                    </span>
                  </div>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                {settings?.consultant_name || currentUser?.username || "Consultant"}
              </h1>
              <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-red-100/90 pt-1">
                <span className="flex items-center gap-1.5">
                  <Building2 className="w-4 h-4" />
                  {settings?.position || "IT System Analyst - OCBC"}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1.5">
                  <User className="w-4 h-4" />
                  Signature:{" "}
                  {settings?.signature_image_path ? (
                    <span className="text-emerald-300 font-medium">Uploaded (.PNG ready)</span>
                  ) : (
                    <span className="text-amber-200">Not set (Click Settings)</span>
                  )}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => setIsSettingsOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-xs font-semibold transition border border-white/20"
              >
                Ubah Profil & TTD
              </button>
              <button
                onClick={() => setIsExportOpen(true)}
                className="px-5 py-2.5 rounded-xl bg-white text-red-600 hover:bg-zinc-100 font-semibold text-xs transition shadow-lg flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Pilih Periode & Download (.xlsx)
              </button>
            </div>
          </div>
        </div>

        {/* Task Form Component */}
        <section>
          <TaskForm
            onTaskSaved={() => {
              fetchTasks();
              showToast("Task berhasil disimpan!");
            }}
            editingTask={editingTask}
            onCancelEdit={() => setEditingTask(null)}
          />
        </section>

        {/* Task Table Component */}
        <section>
          <TaskTable
            tasks={tasks}
            loading={loading}
            onEditTask={(task) => {
              setEditingTask(task);
              window.scrollTo({ top: 120, behavior: "smooth" });
            }}
            onDeleteTask={handleDeleteTask}
          />
        </section>
      </main>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSettingsSaved={() => {
          fetchSettings();
          showToast("Pengaturan profil berhasil diperbarui!");
        }}
      />

      {/* Export Date Range Modal */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        tasks={tasks}
        consultantName={settings?.consultant_name}
      />

      {/* Holiday Management Modal */}
      <HolidayModal
        isOpen={isHolidayOpen}
        onClose={() => setIsHolidayOpen(false)}
      />

      {/* Admin User Management Modal */}
      {currentUser?.role === "ADMIN" && (
        <UserManagementModal
          isOpen={isUsersOpen}
          onClose={() => setIsUsersOpen(false)}
          currentUserId={currentUser.id}
        />
      )}

      {/* AI Chat Assistant */}
      <ChatAssistant onDataChanged={fetchTasks} />

      {/* Footer */}
      <footer className="border-t border-zinc-200 dark:border-zinc-800 py-6 text-center text-xs text-zinc-500">
        OCBC Task Logger • Auto-fill Timesheet Template 79 • Formula Protected
      </footer>
    </div>
  );
}
