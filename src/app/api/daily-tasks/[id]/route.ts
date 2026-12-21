import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

const VALID_STATUS = ["TODO", "IN_PROGRESS", "BLOCKED", "DONE"];
const VALID_PRIORITY = ["NORMAL", "URGENT"];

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
    const { status, priority, title, description } = body;

    const existingTask = await prisma.dailyTask.findFirst({
      where: { id, user_id: user.id },
    });
    if (!existingTask) {
      return NextResponse.json(
        { success: false, error: "Task tidak ditemukan atau tidak milik Anda" },
        { status: 404 }
      );
    }

    if (status !== undefined && !VALID_STATUS.includes(status)) {
      return NextResponse.json(
        { success: false, error: "Status task tidak valid" },
        { status: 400 }
      );
    }
    if (priority !== undefined && !VALID_PRIORITY.includes(priority)) {
      return NextResponse.json(
        { success: false, error: "Prioritas task tidak valid" },
        { status: 400 }
      );
    }
    if (title !== undefined && (typeof title !== "string" || !title.trim())) {
      return NextResponse.json(
        { success: false, error: "Judul task wajib diisi" },
        { status: 400 }
      );
    }

    const nextStatus = status || existingTask.status;
    const updatedTask = await prisma.dailyTask.update({
      where: { id },
      data: {
        status: nextStatus,
        priority: priority || existingTask.priority,
        title: title !== undefined ? title.trim() : existingTask.title,
        description:
          description !== undefined ? description : existingTask.description,
        completed_at:
          nextStatus === "DONE"
            ? existingTask.completed_at || new Date()
            : null,
      },
    });

    return NextResponse.json({ success: true, data: updatedTask });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal memperbarui daily task";
    console.error("PATCH /api/daily-tasks/[id] error:", error);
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

    const existingTask = await prisma.dailyTask.findFirst({
      where: { id, user_id: user.id },
    });
    if (!existingTask) {
      return NextResponse.json(
        { success: false, error: "Task tidak ditemukan atau tidak milik Anda" },
        { status: 404 }
      );
    }

    await prisma.dailyTask.delete({ where: { id } });

    return NextResponse.json({
      success: true,
      message: "Task dihapus berhasil",
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal menghapus daily task";
    console.error("DELETE /api/daily-tasks/[id] error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
