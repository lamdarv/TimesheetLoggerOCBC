import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");
    const isPinned = searchParams.get("isPinned");

    let whereClause: any = { user_id: user.id };

    if (category) {
      whereClause.category = category;
    }
    if (isPinned !== undefined) {
      whereClause.is_pinned = isPinned === "true";
    }

    const importantNotes = await prisma.importantNote.findMany({
      where: whereClause,
      orderBy: [{ is_pinned: "desc" }, { updated_at: "desc" }],
    });

    return NextResponse.json({ success: true, data: importantNotes });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memuat important notes";
    console.error("GET /api/notes error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const body = await request.json();
    const { title, content, category, is_code, is_pinned } = body;

    if (!title) {
      return NextResponse.json(
        { success: false, error: "Judul catatan wajib diisi" },
        { status: 400 }
      );
    }

    const importantNote = await prisma.importantNote.create({
      data: {
        user_id: user.id,
        title,
        content: content || "",
        category: category || "GENERAL",
        is_code: is_code || false,
        is_pinned: is_pinned || false,
      },
    });

    return NextResponse.json({ success: true, data: importantNote }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal membuat important note";
    console.error("POST /api/notes error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const body = await request.json();
    const { id, title, content, category, is_code, is_pinned } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID catatan wajib disediakan" },
        { status: 400 }
      );
    }

    // Validasi ownership
    const existingNote = await prisma.importantNote.findFirst({
      where: { id, user_id: user.id },
    });

    if (!existingNote) {
      return NextResponse.json(
        { success: false, error: "Catatan tidak ditemukan atau tidak milik Anda" },
        { status: 404 }
      );
    }

    const updatedNote = await prisma.importantNote.update({
      where: { id },
      data: {
        title: title !== undefined ? title : existingNote.title,
        content: content !== undefined ? content : existingNote.content,
        category: category !== undefined ? category : existingNote.category,
        is_code: is_code !== undefined ? is_code : existingNote.is_code,
        is_pinned: is_pinned !== undefined ? is_pinned : existingNote.is_pinned,
      },
    });

    return NextResponse.json({ success: true, data: updatedNote });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memperbarui important note";
    console.error("PUT /api/notes error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID catatan wajib disediakan" },
        { status: 400 }
      );
    }

    // Validasi ownership
    const existingNote = await prisma.importantNote.findFirst({
      where: { id, user_id: user.id },
    });

    if (!existingNote) {
      return NextResponse.json(
        { success: false, error: "Catatan tidak ditemukan atau tidak milik Anda" },
        { status: 404 }
      );
    }

    await prisma.importantNote.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Catatan dihapus berhasil" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal menghapus important note";
    console.error("DELETE /api/notes error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}