import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { date, start_time, end_time, total_hours, remarks, attendance_status } = body;

    const updatedTask = await prisma.task.update({
      where: { id },
      data: {
        ...(date && { date: new Date(date) }),
        ...(start_time !== undefined && { start_time }),
        ...(end_time !== undefined && { end_time }),
        ...(total_hours !== undefined && { total_hours: parseFloat(total_hours) || 0 }),
        ...(remarks !== undefined && { remarks }),
        ...(attendance_status !== undefined && { attendance_status }),
      },
    });

    return NextResponse.json({ success: true, data: updatedTask });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update task";
    console.error("PUT /api/tasks/[id] error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    await prisma.task.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Task deleted successfully" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to delete task";
    console.error("DELETE /api/tasks/[id] error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
