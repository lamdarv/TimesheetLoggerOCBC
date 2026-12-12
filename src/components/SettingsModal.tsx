"use client";

import React, { useState, useEffect } from "react";
import { X, Upload, Check, User, Briefcase, FileSignature, Trash2 } from "lucide-react";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsSaved?: () => void;
}

export default function SettingsModal({ isOpen, onClose, onSettingsSaved }: SettingsModalProps) {
  const [name, setName] = useState("Lamda Richo Vanjaya Sumaryadi");
  const [position, setPosition] = useState("IT System Analyst - OCBC");
  const [signatureBase64, setSignatureBase64] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchSettings();
    }
  }, [isOpen]);

  const fetchSettings = async () => {
    try {
      const res = await fetch("/api/settings");
      const json = await res.json();
      if (json.success && json.data) {
        setName(json.data.consultant_name || "Lamda Richo Vanjaya Sumaryadi");
        setPosition(json.data.position || "IT System Analyst - OCBC");
        setSignatureBase64(json.data.signature_image_path || null);
      }
    } catch (err) {
      console.error("Failed to load settings:", err);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.includes("png")) {
      setMessage({ type: "error", text: "Please upload a PNG file with transparent background." });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setSignatureBase64(reader.result);
        setMessage(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setMessage(null);

    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consultant_name: name,
          position: position,
          signature_image_path: signatureBase64,
        }),
      });
      const data = await res.json();

      if (data.success) {
        setMessage({ type: "success", text: "Settings and signature saved successfully!" });
        if (onSettingsSaved) onSettingsSaved();
        setTimeout(() => {
          onClose();
          setMessage(null);
        }, 1200);
      } else {
        setMessage({ type: "error", text: data.error || "Failed to save settings" });
      }
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "Error saving settings";
      setMessage({ type: "error", text: errorMsg });
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/50">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 rounded-xl">
              <FileSignature className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">Consultant Settings</h3>
              <p className="text-xs text-zinc-500">Configure your profile & timesheet signature</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-6 space-y-5">
          {message && (
            <div
              className={`p-3 rounded-xl text-sm flex items-center gap-2 ${
                message.type === "success"
                  ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                  : "bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800"
              }`}
            >
              {message.type === "success" && <Check className="w-4 h-4 shrink-0" />}
              <span>{message.text}</span>
            </div>
          )}

          {/* Consultant Name */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1.5">
              Consultant Full Name
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Lamda Richo Vanjaya Sumaryadi"
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-300 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 dark:text-zinc-100 outline-none transition"
              />
            </div>
          </div>

          {/* Position */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1.5">
              Position & Client
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                <Briefcase className="w-4 h-4" />
              </div>
              <input
                type="text"
                required
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="e.g. IT System Analyst - OCBC"
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-300 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 dark:text-zinc-100 outline-none transition"
              />
            </div>
          </div>

          {/* Signature Uploader */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1.5">
              Employee Signature (.PNG with transparent background)
            </label>

            {signatureBase64 ? (
              <div className="relative border border-zinc-200 dark:border-zinc-700 rounded-xl p-4 bg-zinc-50/50 dark:bg-zinc-800/40 flex flex-col items-center justify-center group">
                <div className="h-28 w-full max-w-xs flex items-center justify-center bg-[repeating-conic-gradient(#e2e8f0_0_90deg,#f8fafc_0_180deg)_0_0/16px_16px] dark:bg-[repeating-conic-gradient(#27272a_0_90deg,#18181b_0_180deg)_0_0/16px_16px] rounded-lg border border-zinc-200 dark:border-zinc-700 p-2">
                  <img
                    src={signatureBase64}
                    alt="Signature preview"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <label className="cursor-pointer text-xs font-medium text-red-600 dark:text-red-400 hover:underline">
                    Change image
                    <input
                      type="file"
                      accept="image/png"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                  </label>
                  <span className="text-zinc-300 dark:text-zinc-700">•</span>
                  <button
                    type="button"
                    onClick={() => setSignatureBase64(null)}
                    className="text-xs font-medium text-zinc-500 hover:text-red-500 flex items-center gap-1 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              </div>
            ) : (
              <label className="border-2 border-dashed border-zinc-300 dark:border-zinc-700 hover:border-red-500 dark:hover:border-red-500 rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer bg-zinc-50 dark:bg-zinc-800/50 hover:bg-red-50/20 dark:hover:bg-red-950/20 transition text-center">
                <div className="p-3 bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 rounded-full mb-2">
                  <Upload className="w-5 h-5" />
                </div>
                <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                  Click to upload signature .PNG
                </span>
                <span className="text-xs text-zinc-400 mt-1">
                  Transparent PNG recommended (used in cell C50 Excel Timesheet)
                </span>
                <input
                  type="file"
                  accept="image/png"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </label>
            )}
          </div>

          {/* Modal Footer */}
          <div className="pt-3 flex items-center justify-end gap-3 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-xl shadow-md shadow-red-600/20 transition flex items-center gap-2"
            >
              {isSaving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
