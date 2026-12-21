import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

const VALID_STATUS = ["TODO", "IN_PROGRESS", "BLOCKED", "DONE"];
const VALID_PRIORITY = ["NORMAL", "URGENT"];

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

    const whereClause: Record<string, unknown> = { user_id: user.id };

    if (status) {
      whereClause.status = status;
    }
    if (priority) {
      whereClause.priority = priority;
    }
    if (dateFrom || dateTo) {
      const dateFilter: { gte?: Date; lte?: Date } = {};
      if (dateFrom) {
        dateFilter.gte = new Date(dateFrom);
      }
      if (dateTo) {
        dateFilter.lte = new Date(dateTo);
      }
      whereClause.task_date = dateFilter;
    }

    const dailyTasks = await prisma.dailyTask.findMany({
      where: whereClause,
      orderBy: [{ task_date: "desc" }, { created_at: "desc" }],
    });

    return NextResponse.json({ success: true, data: dailyTasks });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat daily tasks";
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
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description : "";
    const status = body.status ?? "TODO";
    const priority = body.priority ?? "NORMAL";
    const task_date = body.task_date;

    if (!title) {
      return NextResponse.json(
        { success: false, error: "Judul task wajib diisi" },
        { status: 400 }
      );
    }
    if (!VALID_STATUS.includes(status)) {
      return NextResponse.json(
        { success: false, error: "Status task tidak valid" },
        { status: 400 }
      );
    }
    if (!VALID_PRIORITY.includes(priority)) {
      return NextResponse.json(
        { success: false, error: "Prioritas task tidak valid" },
        { status: 400 }
      );
    }

    const dailyTask = await prisma.dailyTask.create({
      data: {
        user_id: user.id,
        title,
        description,
        status,
        priority,
        task_date: task_date ? new Date(task_date) : new Date(),
      },
    });

    return NextResponse.json(
      { success: true, data: dailyTask },
      { status: 201 }
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal membuat daily task";
    console.error("POST /api/daily-tasks error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
