import { prisma } from "@/lib/prisma";

export const MAX_NOTE_IMAGES = 3;
export const MAX_NOTE_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB per gambar
export const ALLOWED_NOTE_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
];

export function parseImages(value: unknown): { images?: string[]; error?: string } {
  if (value === undefined) return {};
  if (!Array.isArray(value)) {
    return { error: "Format lampiran gambar tidak valid" };
  }
  if (value.length > MAX_NOTE_IMAGES) {
    return { error: `Maksimal ${MAX_NOTE_IMAGES} gambar per catatan` };
  }

  const images: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !item.startsWith("data:")) {
      return { error: "Lampiran gambar harus berupa Data URL" };
    }
    const match = item.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      return { error: "Format Data URL gambar tidak valid" };
    }
    const mimeType = match[1].toLowerCase();
    if (!ALLOWED_NOTE_IMAGE_TYPES.includes(mimeType)) {
      return { error: "Format gambar harus PNG, JPG, JPEG, atau WEBP" };
    }
    const base64 = match[2];
    const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
    const bytes = Math.floor((base64.length * 3) / 4) - padding;
    if (bytes > MAX_NOTE_IMAGE_BYTES) {
      return { error: "Ukuran setiap gambar maksimal 2 MB" };
    }
    images.push(item);
  }
  return { images };
}

export async function resolveLabelId(
  userId: string,
  value: unknown
): Promise<{ labelId?: string | null; error?: string }> {
  if (value === undefined) return {};
  if (value === null || value === "") return { labelId: null };
  if (typeof value !== "string") {
    return { error: "Label tidak valid" };
  }
  const label = await prisma.noteLabel.findFirst({
    where: { id: value, user_id: userId },
  });
  if (!label) {
    return { error: "Label tidak ditemukan atau tidak milik Anda" };
  }
  return { labelId: value };
}
