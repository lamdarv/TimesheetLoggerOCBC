import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const startDateParam = searchParams.get("startDate");
    const endDateParam = searchParams.get("endDate");
    const month = searchParams.get("month");
    const year = searchParams.get("year");

    let dateFilter = {};
    if (startDateParam && endDateParam) {
      const [sy, sm, sd] = startDateParam.split("-").map(Number);
      const [ey, em, ed] = endDateParam.split("-").map(Number);
      const start = new Date(Date.UTC(sy, sm - 1, sd, 0, 0, 0, 0));
      const end = new Date(Date.UTC(ey, em - 1, ed, 23, 59, 59, 999));
      dateFilter = {
        date: {
          gte: start,
          lte: end,
        },
      };
    } else if (month && year) {
      const m = parseInt(month, 10);
      const y = parseInt(year, 10);
      const startDate = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0));
      const endDate = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
      dateFilter = {
        date: {
          gte: startDate,
          lte: endDate,
        },
      };
    }

    const tasks = await prisma.task.findMany({
      where: {
        user_id: user.id,
        ...dateFilter,
      },
      orderBy: {
        date: "asc",
      },
    });

    return NextResponse.json({ success: true, data: tasks });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch tasks";
    console.error("GET /api/tasks error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();

    // Support batch creation: if body is an array or has a `tasks` array
    const taskList = Array.isArray(body) ? body : Array.isArray(body.tasks) ? body.tasks : null;

    if (taskList && taskList.length > 0) {
      type TaskInsertInput = {
        date: string | Date;
        start_time?: string;
        end_time?: string;
        total_hours?: number | string;
        remarks?: string;
        attendance_status?: string;
      };

      const dataToInsert = taskList
        .filter((t: TaskInsertInput) => t && t.date)
        .map((t: TaskInsertInput) => {
          const dateStr = String(t.date).slice(0, 10);
          const [y, m, d] = dateStr.split("-").map(Number);
          return {
            user_id: user.id,
            date: new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0)),
            start_time: t.start_time || "",
            end_time: t.end_time || "",
            total_hours: parseFloat(String(t.total_hours)) || 0,
            remarks: t.remarks || "",
            attendance_status: t.attendance_status || "Kerja",
          };
        });

      if (dataToInsert.length === 0) {
        return NextResponse.json(
          { success: false, error: "No valid tasks provided in batch" },
          { status: 400 }
        );
      }

      const result = await prisma.task.createMany({
        data: dataToInsert,
      });

      return NextResponse.json(
        {
          success: true,
          count: result.count,
          message: `${result.count} tasks created successfully`,
        },
        { status: 201 }
      );
    }

    const { date, start_time, end_time, total_hours, remarks, attendance_status } = body;

    if (!date) {
      return NextResponse.json(
        { success: false, error: "Date is required" },
        { status: 400 }
      );
    }

    const dateStr = String(date).slice(0, 10);
    const [y, m, d] = dateStr.split("-").map(Number);
    const taskDate = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));

    const task = await prisma.task.create({
      data: {
        user_id: user.id,
        date: taskDate,
        start_time: start_time || "",
        end_time: end_time || "",
        total_hours: parseFloat(total_hours) || 0,
        remarks: remarks || "",
        attendance_status: attendance_status || "Kerja",
      },
    });

    return NextResponse.json({ success: true, data: task }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to create task";
    console.error("POST /api/tasks error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "Task ID is required" }, { status: 400 });
    }

    const deleted = await prisma.task.deleteMany({
      where: { id, user_id: user.id },
    });

    if (deleted.count === 0) {
      return NextResponse.json({ success: false, error: "Task not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: "Task deleted successfully" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to delete task";
    console.error("DELETE /api/tasks error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
