import { prisma } from "@/lib/prisma";

export const NOTE_LABEL_COLORS = [
  "blue",
  "amber",
  "emerald",
  "rose",
  "violet",
  "slate",
] as const;

export type NoteLabelColor = (typeof NOTE_LABEL_COLORS)[number];

export const DEFAULT_NOTE_LABELS: Array<{
  name: string;
  color: NoteLabelColor;
}> = [
  { name: "SQL Query", color: "blue" },
  { name: "Arahan Atasan", color: "amber" },
  { name: "UAT / Testing", color: "emerald" },
  { name: "Lainnya", color: "slate" },
];

export function normalizeLabelColor(value: unknown): NoteLabelColor {
  if (typeof value !== "string") return "slate";
  const normalized = value.trim().toLowerCase();
  return (NOTE_LABEL_COLORS as readonly string[]).includes(normalized)
    ? (normalized as NoteLabelColor)
    : "slate";
}

export async function ensureDefaultNoteLabels(userId: string): Promise<void> {
  await prisma.noteLabel.createMany({
    data: DEFAULT_NOTE_LABELS.map((label) => ({
      user_id: userId,
      name: label.name,
      color: label.color,
      is_default: true,
    })),
    skipDuplicates: true,
  });
}
