import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { parseImages, resolveLabelId } from "@/lib/note-payload";

export const maxDuration = 60;

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const { id } = await params;
    const body = await request.json();
    const { title, content, is_code, is_pinned } = body;

    const existingNote = await prisma.importantNote.findFirst({
      where: { id, user_id: user.id },
    });
    if (!existingNote) {
      return NextResponse.json(
        { success: false, error: "Catatan tidak ditemukan atau tidak milik Anda" },
        { status: 404 }
      );
    }

    const parsedImages = parseImages(body.images);
    if (parsedImages.error) {
      return NextResponse.json(
        { success: false, error: parsedImages.error },
        { status: 400 }
      );
    }

    const labelResult = await resolveLabelId(user.id, body.label_id);
    if (labelResult.error) {
      return NextResponse.json(
        { success: false, error: labelResult.error },
        { status: 400 }
      );
    }

    if (title !== undefined && (typeof title !== "string" || !title.trim())) {
      return NextResponse.json(
        { success: false, error: "Judul catatan wajib diisi" },
        { status: 400 }
      );
    }

    const updatedNote = await prisma.importantNote.update({
      where: { id },
      data: {
        title: title !== undefined ? title.trim() : existingNote.title,
        content: content !== undefined ? content : existingNote.content,
        label_id:
          labelResult.labelId !== undefined
            ? labelResult.labelId
            : existingNote.label_id,
        images:
          parsedImages.images !== undefined
            ? parsedImages.images
            : existingNote.images,
        is_code: is_code !== undefined ? Boolean(is_code) : existingNote.is_code,
        is_pinned:
          is_pinned !== undefined ? Boolean(is_pinned) : existingNote.is_pinned,
      },
      include: { label: true },
    });

    return NextResponse.json({ success: true, data: updatedNote });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal memperbarui important note";
    console.error("PUT /api/notes/[id] error:", error);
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

    const existingNote = await prisma.importantNote.findFirst({
      where: { id, user_id: user.id },
    });
    if (!existingNote) {
      return NextResponse.json(
        { success: false, error: "Catatan tidak ditemukan atau tidak milik Anda" },
        { status: 404 }
      );
    }

    await prisma.importantNote.delete({ where: { id } });

    return NextResponse.json({
      success: true,
      message: "Catatan dihapus berhasil",
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal menghapus important note";
    console.error("DELETE /api/notes/[id] error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
