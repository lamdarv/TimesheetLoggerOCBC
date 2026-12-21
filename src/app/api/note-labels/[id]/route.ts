import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { normalizeLabelColor } from "@/lib/note-labels";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.noteLabel.findFirst({
      where: { id, user_id: user.id },
    });
    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Label tidak ditemukan atau tidak milik Anda" },
        { status: 404 }
      );
    }

    const data: { name?: string; color?: string } = {};

    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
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
        where: {
          user_id: user.id,
          name: { equals: name, mode: "insensitive" },
          id: { not: id },
        },
      });
      if (duplicate) {
        return NextResponse.json(
          { success: false, error: `Label "${name}" sudah ada` },
          { status: 409 }
        );
      }
      data.name = name;
    }

    if (body.color !== undefined) {
      data.color = normalizeLabelColor(body.color);
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { success: false, error: "Tidak ada perubahan yang dikirim" },
        { status: 400 }
      );
    }

    const updated = await prisma.noteLabel.update({
      where: { id },
      data,
      include: { _count: { select: { notes: true } } },
    });

    const { _count, ...label } = updated;
    return NextResponse.json({
      success: true,
      data: { ...label, note_count: _count.notes },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal memperbarui label catatan";
    console.error("PATCH /api/note-labels/[id] error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const { id } = await params;

    const existing = await prisma.noteLabel.findFirst({
      where: { id, user_id: user.id },
    });
    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Label tidak ditemukan atau tidak milik Anda" },
        { status: 404 }
      );
    }

    await prisma.$transaction([
      prisma.importantNote.updateMany({
        where: { user_id: user.id, label_id: id },
        data: { label_id: null },
      }),
      prisma.noteLabel.delete({ where: { id } }),
    ]);

    return NextResponse.json({
      success: true,
      message: `Label "${existing.name}" berhasil dihapus. Catatan terkait tidak ikut terhapus.`,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal menghapus label catatan";
    console.error("DELETE /api/note-labels/[id] error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
