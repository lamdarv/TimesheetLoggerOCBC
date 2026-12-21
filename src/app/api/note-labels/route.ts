import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import {
  ensureDefaultNoteLabels,
  normalizeLabelColor,
} from "@/lib/note-labels";

export async function GET() {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const existing = await prisma.noteLabel.count({
      where: { user_id: user.id },
    });
    if (existing === 0) {
      await ensureDefaultNoteLabels(user.id);
    }

    const labels = await prisma.noteLabel.findMany({
      where: { user_id: user.id },
      orderBy: [{ is_default: "desc" }, { name: "asc" }],
      include: { _count: { select: { notes: true } } },
    });

    return NextResponse.json({
      success: true,
      data: labels.map(({ _count, ...label }) => ({
        ...label,
        note_count: _count.notes,
      })),
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat label catatan";
    console.error("GET /api/note-labels error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const color = normalizeLabelColor(body.color);

    if (!name) {
      return NextResponse.json(
        { success: false, error: "Nama label wajib diisi" },
        { status: 400 }
      );
    }
    if (name.length > 40) {
      return NextResponse.json(
        { success: false, error: "Nama label maksimal 40 karakter" },
        { status: 400 }
      );
    }

    const duplicate = await prisma.noteLabel.findFirst({
      where: { user_id: user.id, name: { equals: name, mode: "insensitive" } },
    });
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: `Label "${name}" sudah ada` },
        { status: 409 }
      );
    }

    const label = await prisma.noteLabel.create({
      data: { user_id: user.id, name, color },
    });

    return NextResponse.json(
      { success: true, data: { ...label, note_count: 0 } },
      { status: 201 }
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal membuat label catatan";
    console.error("POST /api/note-labels error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
