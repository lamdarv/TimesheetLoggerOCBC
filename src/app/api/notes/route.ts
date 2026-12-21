import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { parseImages, resolveLabelId } from "@/lib/note-payload";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const { searchParams } = new URL(request.url);
    const labelId = searchParams.get("labelId");
    const isPinned = searchParams.get("isPinned");
    const search = searchParams.get("search")?.trim();

    const whereClause: Record<string, unknown> = { user_id: user.id };

    if (labelId === "none") {
      whereClause.label_id = null;
    } else if (labelId) {
      whereClause.label_id = labelId;
    }
    if (isPinned !== null && isPinned !== undefined) {
      whereClause.is_pinned = isPinned === "true";
    }
    if (search) {
      whereClause.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { content: { contains: search, mode: "insensitive" } },
      ];
    }

    const importantNotes = await prisma.importantNote.findMany({
      where: whereClause,
      include: { label: true },
      orderBy: [{ is_pinned: "desc" }, { updated_at: "desc" }],
    });

    return NextResponse.json({ success: true, data: importantNotes });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat important notes";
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
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const content = typeof body.content === "string" ? body.content : "";
    const isCode = body.is_code === true;
    const isPinned = body.is_pinned === true;

    if (!title) {
      return NextResponse.json(
        { success: false, error: "Judul catatan wajib diisi" },
        { status: 400 }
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

    const importantNote = await prisma.importantNote.create({
      data: {
        user_id: user.id,
        title,
        content,
        label_id: labelResult.labelId ?? null,
        images: parsedImages.images ?? [],
        is_code: isCode,
        is_pinned: isPinned,
      },
      include: { label: true },
    });

    return NextResponse.json(
      { success: true, data: importantNote },
      { status: 201 }
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal membuat important note";
    console.error("POST /api/notes error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
