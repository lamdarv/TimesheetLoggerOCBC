import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const priority = searchParams.get("priority");
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");

    let whereClause: any = { user_id: user.id };

    if (status) {
      whereClause.status = status;
    }
    if (priority) {
      whereClause.priority = priority;
    }
    if (dateFrom || dateTo) {
      whereClause.task_date = {};
      if (dateFrom) {
        whereClause.task_date.gte = new Date(dateFrom);
      }
      if (dateTo) {
        whereClause.task_date.lte = new Date(dateTo);
      }
    }

    const dailyTasks = await prisma.dailyTask.findMany({
      where: whereClause,
      orderBy: [{ task_date: "desc" }, { created_at: "desc" }],
    });

    return NextResponse.json({ success: true, data: dailyTasks });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memuat daily tasks";
    console.error("GET /api/daily-tasks error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const body = await request.json();
    const { title, description, status, priority, task_date } = body;

    if (!title) {
      return NextResponse.json(
        { success: false, error: "Judul task wajib diisi" },
        { status: 400 }
      );
    }

    const dailyTask = await prisma.dailyTask.create({
      data: {
        user_id: user.id,
        title,
        description: description || "",
        status: status || "TODO",
        priority: priority || "NORMAL",
        task_date: task_date ? new Date(task_date) : new Date(),
      },
    });

    return NextResponse.json({ success: true, data: dailyTask }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal membuat daily task";
    console.error("POST /api/daily-tasks error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authResult = await requireAuth();
    if (authResult.errorResponse) return authResult.errorResponse;
    const user = authResult.user;

    const body = await request.json();
    const { id, status, priority, title, description } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID task wajib disediakan" },
        { status: 400 }
      );
    }

    // Validasi ownership
    const existingTask = await prisma.dailyTask.findFirst({
      where: { id, user_id: user.id },
    });

    if (!existingTask) {
      return NextResponse.json(
        { success: false, error: "Task tidak ditemukan atau tidak milik Anda" },
        { status: 404 }
      );
    }

    const nextStatus = status || existingTask.status;
    const updatedTask = await prisma.dailyTask.update({
      where: { id },
      data: {
        status: nextStatus,
        priority: priority || existingTask.priority,
        title: title !== undefined ? title : existingTask.title,
        description: description !== undefined ? description : existingTask.description,
        completed_at:
          nextStatus === "DONE"
            ? existingTask.completed_at || new Date()
            : null,
      },
    });

    return NextResponse.json({ success: true, data: updatedTask });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memperbarui daily task";
    console.error("PATCH /api/daily-tasks error:", error);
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
        { success: false, error: "ID task wajib disediakan" },
        { status: 400 }
      );
    }

    // Validasi ownership
    const existingTask = await prisma.dailyTask.findFirst({
      where: { id, user_id: user.id },
    });

    if (!existingTask) {
      return NextResponse.json(
        { success: false, error: "Task tidak ditemukan atau tidak milik Anda" },
        { status: 404 }
      );
    }

    await prisma.dailyTask.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Task dihapus berhasil" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal menghapus daily task";
    console.error("DELETE /api/daily-tasks error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}