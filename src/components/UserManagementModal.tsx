"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Users,
  UserPlus,
  Trash2,
  KeyRound,
  Shield,
  User as UserIcon,
  CheckCircle,
  AlertCircle,
  Check,
} from "lucide-react";

interface ManagedUser {
  id: string;
  username: string;
  role: "ADMIN" | "USER";
  created_at: string;
  settings?: {
    consultant_name: string;
    position: string;
  } | null;
}

interface UserManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  onUsersChanged?: () => void;
}

export default function UserManagementModal({
  isOpen,
  onClose,
  currentUserId,
  onUsersChanged,
}: UserManagementModalProps) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Add user form state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [consultantName, setConsultantName] = useState("");
  const [position, setPosition] = useState("IT System Analyst - OCBC");
  const [role, setRole] = useState<"USER" | "ADMIN">("USER");
  const [isCreating, setIsCreating] = useState(false);

  // Reset password inline state
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");
  const [isUpdatingId, setIsUpdatingId] = useState<string | null>(null);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/users");
      const data = await res.json();
      if (data.success) {
        setUsers(data.data || []);
      } else {
        setError(data.error || "Gagal memuat daftar user.");
      }
    } catch {
      setError("Terjadi kesalahan saat memuat daftar user.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      setSuccess(null);
      setResetUserId(null);
      setResetPasswordVal("");
      try {
        const res = await fetch("/api/users");
        const data = await res.json();
        if (cancelled) return;
        if (data.success) {
          setUsers(data.data || []);
        } else {
          setError(data.error || "Gagal memuat daftar user.");
        }
      } catch {
        if (!cancelled) setError("Terjadi kesalahan saat memuat daftar user.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsCreating(true);

    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          password,
          consultant_name: consultantName,
          position,
          role,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Gagal menambahkan user baru.");
        return;
      }

      setSuccess(`User "${data.data.username}" berhasil dibuat!`);
      setUsername("");
      setPassword("");
      setConsultantName("");
      setPosition("IT System Analyst - OCBC");
      setRole("USER");
      await fetchUsers();
      onUsersChanged?.();
    } catch {
      setError("Terjadi kesalahan saat membuat user.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleResetPassword = async (id: string) => {
    if (!resetPasswordVal || resetPasswordVal.length < 6) {
      setError("Password baru minimal 6 karakter.");
      return;
    }
    setError(null);
    setSuccess(null);
    setIsUpdatingId(id);

    try {
      const res = await fetch(`/api/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: resetPasswordVal }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Gagal mereset password.");
        return;
      }

      setSuccess(`Password untuk "${data.data.username}" berhasil diperbarui!`);
      setResetUserId(null);
      setResetPasswordVal("");
    } catch {
      setError("Terjadi kesalahan saat mereset password.");
    } finally {
      setIsUpdatingId(null);
    }
  };

  const handleToggleRole = async (u: ManagedUser) => {
    const nextRole = u.role === "ADMIN" ? "USER" : "ADMIN";
    if (
      !confirm(
        `Ubah role "${u.username}" dari ${u.role} menjadi ${nextRole}?`
      )
    )
      return;

    setError(null);
    setSuccess(null);
    setIsUpdatingId(u.id);

    try {
      const res = await fetch(`/api/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Gagal mengubah role.");
        return;
      }

      setSuccess(`Role "${u.username}" berhasil diubah menjadi ${nextRole}.`);
      await fetchUsers();
      onUsersChanged?.();
    } catch {
      setError("Terjadi kesalahan saat mengubah role.");
    } finally {
      setIsUpdatingId(null);
    }
  };

  const handleDeleteUser = async (u: ManagedUser) => {
    if (
      !confirm(
        `Hapus permanen akun "${u.username}" beserta seluruh task & pengaturannya?`
      )
    )
      return;

    setError(null);
    setSuccess(null);
    setIsUpdatingId(u.id);

    try {
      const res = await fetch(`/api/users/${u.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Gagal menghapus user.");
        return;
      }

      setSuccess(data.message || `User "${u.username}" berhasil dihapus.`);
      await fetchUsers();
      onUsersChanged?.();
    } catch {
      setError("Terjadi kesalahan saat menghapus user.");
    } finally {
      setIsUpdatingId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 rounded-2xl">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-base">
                Kelola Akun Pengguna (Admin)
              </h3>
              <p className="text-xs text-zinc-500">
                Tambah konsultan baru, reset password, atau kelola hak akses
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

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* Create User Form */}
          <form
            onSubmit={handleCreateUser}
            className="bg-zinc-50/80 dark:bg-zinc-800/30 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 space-y-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              <UserPlus className="w-4 h-4 text-red-600" />
              <span>Tambah Konsultan Baru</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Username *
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="mis. budi.santoso"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Password Awal *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Nama Lengkap Konsultan *
                </label>
                <input
                  type="text"
                  required
                  value={consultantName}
                  onChange={(e) => setConsultantName(e.target.value)}
                  placeholder="Nama yang tercetak di Excel"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                    Posisi / Jabatan
                  </label>
                  <input
                    type="text"
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                    Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) =>
                      setRole(e.target.value === "ADMIN" ? "ADMIN" : "USER")
                    }
                    className="w-full px-2.5 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
                  >
                    <option value="USER">USER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isCreating}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-xl shadow-sm transition disabled:opacity-60 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{isCreating ? "Menyimpan..." : "Buat Akun"}</span>
              </button>
            </div>
          </form>

          {/* Users Table */}
          <div className="border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 bg-zinc-50 dark:bg-zinc-800/40 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Daftar Akun Terdaftar ({users.length})
              </span>
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-zinc-400">
                Memuat daftar pengguna...
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-100 dark:border-zinc-800 text-zinc-500 uppercase text-[11px]">
                      <th className="py-2.5 px-4">Username</th>
                      <th className="py-2.5 px-4">Konsultan & Posisi</th>
                      <th className="py-2.5 px-4">Role</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {users.map((u) => {
                      const isSelf = u.id === currentUserId;
                      const isResetting = resetUserId === u.id;
                      return (
                        <React.Fragment key={u.id}>
                          <tr className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
                            <td className="py-3 px-4 font-mono font-medium text-zinc-900 dark:text-zinc-100">
                              <div className="flex items-center gap-1.5">
                                <span>{u.username}</span>
                                {isSelf && (
                                  <span className="px-1.5 py-0.5 text-[10px] rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-sans">
                                    Anda
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-zinc-800 dark:text-zinc-200">
                                {u.settings?.consultant_name || "-"}
                              </div>
                              <div className="text-[11px] text-zinc-400">
                                {u.settings?.position || "-"}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <button
                                type="button"
                                disabled={isSelf || isUpdatingId === u.id}
                                onClick={() => handleToggleRole(u)}
                                title={
                                  isSelf
                                    ? "Tidak dapat mengubah role sendiri"
                                    : "Klik untuk ubah role"
                                }
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition ${
                                  u.role === "ADMIN"
                                    ? "bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800"
                                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700"
                                } disabled:opacity-70`}
                              >
                                {u.role === "ADMIN" ? (
                                  <Shield className="w-3 h-3" />
                                ) : (
                                  <UserIcon className="w-3 h-3" />
                                )}
                                {u.role}
                              </button>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetUserId(isResetting ? null : u.id);
                                    setResetPasswordVal("");
                                  }}
                                  className="p-1.5 text-zinc-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded-lg transition"
                                  title="Reset Password"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isSelf || isUpdatingId === u.id}
                                  onClick={() => handleDeleteUser(u)}
                                  className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition disabled:opacity-30 disabled:pointer-events-none"
                                  title={
                                    isSelf
                                      ? "Tidak dapat menghapus akun sendiri"
                                      : "Hapus User"
                                  }
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                          {isResetting && (
                            <tr className="bg-amber-50/40 dark:bg-amber-950/20">
                              <td colSpan={4} className="px-4 py-2.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] text-zinc-600 dark:text-zinc-300">
                                    Password baru untuk{" "}
                                    <strong>{u.username}</strong>:
                                  </span>
                                  <input
                                    type="password"
                                    value={resetPasswordVal}
                                    onChange={(e) =>
                                      setResetPasswordVal(e.target.value)
                                    }
                                    placeholder="Minimal 6 karakter"
                                    className="flex-1 max-w-xs px-2.5 py-1 text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-amber-500"
                                  />
                                  <button
                                    type="button"
                                    disabled={isUpdatingId === u.id}
                                    onClick={() => handleResetPassword(u.id)}
                                    className="inline-flex items-center gap-1 px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg transition"
                                  >
                                    <Check className="w-3 h-3" />
                                    Simpan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetUserId(null);
                                      setResetPasswordVal("");
                                    }}
                                    className="px-2.5 py-1 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                                  >
                                    Batal
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
