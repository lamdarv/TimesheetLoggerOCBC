import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import ExcelJS from "exceljs";
import path from "path";
import fs from "fs";

export async function GET(request: NextRequest) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const startDateParam = searchParams.get("startDate");
    const endDateParam = searchParams.get("endDate");
    const month = searchParams.get("month");
    const year = searchParams.get("year");
    const customPeriod = searchParams.get("period");

    // 1. Fetch settings for active user
    let settings = await prisma.settings.findUnique({
      where: { user_id: user.id },
    });
    if (!settings) {
      settings = {
        id: "default",
        user_id: user.id,
        consultant_name: user.username,
        position: "IT System Analyst - OCBC",
        signature_image_path: null,
      };
    }

    // 2. Fetch tasks for active user
    let whereClause = {};
    if (startDateParam && endDateParam) {
      const [sy, sm, sd] = startDateParam.split("-").map(Number);
      const [ey, em, ed] = endDateParam.split("-").map(Number);
      const start = new Date(Date.UTC(sy, sm - 1, sd, 0, 0, 0, 0));
      const end = new Date(Date.UTC(ey, em - 1, ed, 23, 59, 59, 999));
      whereClause = {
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
      whereClause = {
        date: {
          gte: startDate,
          lte: endDate,
        },
      };
    }

    const tasks = await prisma.task.findMany({
      where: {
        user_id: user.id,
        ...whereClause,
      },
      orderBy: {
        date: "asc",
      },
    });

    // Fetch holidays within or near the date range
    const holidayList = await prisma.holiday.findMany({
      where: whereClause,
    });
    const holidayMap = new Map<string, string>();
    holidayList.forEach((h) => {
      const ymd = new Date(h.date).toISOString().slice(0, 10);
      holidayMap.set(ymd, h.name);
    });

    // 3. Load Excel template
    const templatePath = path.join(process.cwd(), "Format Timesheet 79.xlsx");
    if (!fs.existsSync(templatePath)) {
      return NextResponse.json(
        { success: false, error: "Template file 'Format Timesheet 79.xlsx' not found." },
        { status: 500 }
      );
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(templatePath);
    const worksheet = workbook.worksheets[0];

    // Indonesian month names and day names
    const indonesianMonths = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ];
    const indonesianDays = [
      "Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"
    ];

    // Group tasks by date string (YYYY-MM-DD)
    const tasksByDate = new Map<string, typeof tasks>();
    tasks.forEach((t) => {
      const ymd = new Date(t.date).toISOString().slice(0, 10);
      if (!tasksByDate.has(ymd)) {
        tasksByDate.set(ymd, []);
      }
      tasksByDate.get(ymd)!.push(t);
    });

    // Compute period string
    let periodStr = customPeriod;
    if (!periodStr) {
      if (startDateParam && endDateParam) {
        const s = new Date(startDateParam);
        const e = new Date(endDateParam);
        periodStr = `${s.getDate()} ${indonesianMonths[s.getMonth()]} ${s.getFullYear()} - ${e.getDate()} ${indonesianMonths[e.getMonth()]} ${e.getFullYear()}`;
      } else if (tasks.length > 0) {
        const firstDate = new Date(tasks[0].date);
        const lastDate = new Date(tasks[tasks.length - 1].date);
        periodStr = `${firstDate.getDate()} ${indonesianMonths[firstDate.getMonth()]} ${firstDate.getFullYear()} - ${lastDate.getDate()} ${indonesianMonths[lastDate.getMonth()]} ${lastDate.getFullYear()}`;
      } else if (month && year) {
        periodStr = `${indonesianMonths[parseInt(month) - 1]} ${year}`;
      } else {
        const now = new Date();
        periodStr = `${indonesianMonths[now.getMonth()]} ${now.getFullYear()}`;
      }
    }

    // 4. Header Injection (Calibri 9 to match the table body)
    // IMPORTANT: ExcelJS shares ONE style object between every cell that used
    // the same style index in the template (e.g. B2 === F8). Writing
    // `cell.font = ...` mutates that shared object and leaks into unrelated
    // cells, so we detach each cell onto its own style object first.
    const headerCells: Array<[string, string]> = [
      ["B2", settings.consultant_name],
      ["B3", settings.position],
      ["B4", periodStr],
    ];
    for (const [ref, value] of headerCells) {
      const cell = worksheet.getCell(ref);
      cell.style = { ...cell.style };
      cell.value = value;
      cell.font = { name: "Calibri", size: 9 };
    }

    // 5. Unmerge any existing template merges in rows 8 to 38 first
    const templateMerges = [...worksheet.model.merges];
    for (const m of templateMerges) {
      const match = m.match(/^([A-Z]+)(\d+):([A-Z]+)\2$/);
      if (match) {
        const r = parseInt(match[2], 10);
        if (r >= 8 && r <= 38) {
          worksheet.unMergeCells(m);
        }
      }
    }

    // Capture standard formatting from row 8
    const r8 = worksheet.getRow(8);
    const standardBorders = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => r8.getCell(c).border);
    const standardAlignments = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => r8.getCell(c).alignment);

    // Clear any template default placeholder texts in rows 8-38
    for (let r = 8; r <= 38; r++) {
      const row = worksheet.getRow(r);
      for (let c = 1; c <= 9; c++) {
        const cell = row.getCell(c);
        // Detach from the shared template style object first (see note above)
        cell.style = { ...cell.style };
        cell.value = null;
        cell.font = { name: "Calibri", size: 9 };
        cell.border = standardBorders[c - 1];
        cell.alignment = standardAlignments[c - 1];
      }
      row.commit();
    }

    // Build timeline items (calendar days from startDate to endDate)
    type TimesheetEntry = {
      type: "task" | "holiday";
      date: Date;
      task?: {
        id?: string;
        date: Date;
        start_time: string;
        end_time: string;
        total_hours: number;
        remarks: string;
        attendance_status: string;
      };
      holidayName?: string;
    };

    const timeline: TimesheetEntry[] = [];

    if (startDateParam && endDateParam) {
      const [sy, sm, sd] = startDateParam.split("-").map(Number);
      const [ey, em, ed] = endDateParam.split("-").map(Number);
      const curr = new Date(Date.UTC(sy, sm - 1, sd));
      const end = new Date(Date.UTC(ey, em - 1, ed));

      while (curr <= end) {
        const ymd = curr.toISOString().slice(0, 10);
        const dayOfWeek = curr.getUTCDay(); // 0: Minggu, 6: Sabtu
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
        const holidayName = holidayMap.get(ymd);

        const dayTasks = tasksByDate.get(ymd) || [];

        if (dayTasks.length > 0) {
          // If there are multiple tasks on the same day, consolidate them into 1 row
          // so that each calendar day takes exactly 1 row (rows 8-38) without overflowing
          if (dayTasks.length === 1) {
            timeline.push({
              type: "task",
              date: new Date(curr),
              task: dayTasks[0],
            });
          } else {
            const workingTasks = dayTasks.filter((t) => t.attendance_status === "Kerja");
            const nonWorkingTasks = dayTasks.filter((t) => t.attendance_status !== "Kerja");

            const validStarts = workingTasks.map((t) => t.start_time).filter(Boolean).sort();
            const validEnds = workingTasks.map((t) => t.end_time).filter(Boolean).sort();
            const totalHours = workingTasks.reduce((sum, t) => sum + (Number(t.total_hours) || 0), 0);
            const combinedRemarks = dayTasks.map((t) => t.remarks).filter(Boolean).join("\n");

            const status = workingTasks.length > 0 ? "Kerja" : (nonWorkingTasks[0]?.attendance_status || "Kerja");

            timeline.push({
              type: "task",
              date: new Date(curr),
              task: {
                id: dayTasks[0].id,
                date: dayTasks[0].date,
                start_time: validStarts[0] || "",
                end_time: validEnds[validEnds.length - 1] || "",
                total_hours: totalHours,
                remarks: combinedRemarks || status,
                attendance_status: status,
              },
            });
          }
        } else if (isWeekend || holidayName) {
          // Holiday row
          const title = isWeekend ? indonesianDays[dayOfWeek] : (holidayName || "Hari Libur");
          timeline.push({
            type: "holiday",
            date: new Date(curr),
            holidayName: title,
          });
        } else {
          // Weekday with no task logged
          timeline.push({
            type: "task",
            date: new Date(curr),
          });
        }

        // Increment day in UTC
        curr.setUTCDate(curr.getUTCDate() + 1);
      }
    } else {
      // Fallback: If no range specified, output all tasks sequentially
      for (const task of tasks) {
        timeline.push({
          type: "task",
          date: new Date(task.date),
          task,
        });
      }
    }

    // 6. Data Loop: Rows 8 to 38
    const maxRows = 38;
    timeline.forEach((item, index) => {
      const rowNumber = 8 + index;
      if (rowNumber > maxRows) return; // Do not exceed row 38 to protect formula rows 41-47

      const row = worksheet.getRow(rowNumber);
      const itemDate = item.date;
      const dateFormatted = `${itemDate.getUTCDate()} ${indonesianMonths[itemDate.getUTCMonth()]} ${itemDate.getUTCFullYear()}`;

      // Helper returning a fresh font object for each cell: Calibri, size 9
      const defaultFont = () => ({ name: "Calibri", size: 9 });

      // Column A: Date
      const cellA = row.getCell(1);
      cellA.value = dateFormatted;
      cellA.font = { name: "Calibri", size: 9, bold: true };
      cellA.alignment = { horizontal: "center", vertical: "middle" };

      if (item.type === "holiday") {
        // Holiday / Weekend row: merge B:I with text in the middle
        worksheet.mergeCells(`B${rowNumber}:I${rowNumber}`);
        const holidayCell = row.getCell(2);
        holidayCell.value = item.holidayName;
        holidayCell.alignment = { horizontal: "center", vertical: "middle" };
        holidayCell.font = { name: "Calibri", size: 9, italic: true };
      } else {
        // Regular task row: merge F:I for remarks
        worksheet.mergeCells(`F${rowNumber}:I${rowNumber}`);

        const task = item.task;
        if (task) {
          const isWorking = task.attendance_status === "Kerja";

          if (isWorking) {
            // Column B: Start Hour
            const cellB = row.getCell(2);
            if (task.start_time) {
              const parts = task.start_time.split(":");
              if (parts.length === 2) {
                const h = parseInt(parts[0], 10);
                const m = parseInt(parts[1], 10);
                const timeFrac = (h + m / 60) / 24;
                cellB.value = timeFrac;
                cellB.numFmt = "hh:mm";
              } else {
                cellB.value = task.start_time;
              }
            } else {
              cellB.value = null;
            }
            cellB.font = defaultFont();
            cellB.alignment = { horizontal: "center", vertical: "middle" };

            // Column C: "-"
            const cellC = row.getCell(3);
            cellC.value = "-";
            cellC.font = { name: "Calibri", size: 9, bold: true };
            cellC.alignment = { horizontal: "center", vertical: "middle" };

            // Column D: End Hour
            const cellD = row.getCell(4);
            if (task.end_time) {
              const parts = task.end_time.split(":");
              if (parts.length === 2) {
                const h = parseInt(parts[0], 10);
                const m = parseInt(parts[1], 10);
                const timeFrac = (h + m / 60) / 24;
                cellD.value = timeFrac;
                cellD.numFmt = "hh:mm";
              } else {
                cellD.value = task.end_time;
              }
            } else {
              cellD.value = null;
            }
            cellD.font = defaultFont();
            cellD.alignment = { horizontal: "center", vertical: "middle" };

            // Column E: Total Hour (Numeric duration: e.g. 8, 4, 3.5)
            const cellE = row.getCell(5);
            const totalH = Number(task.total_hours) || 0;
            cellE.value = totalH;
            cellE.numFmt = "General"; // Reset any time format so it renders as plain number
            cellE.font = defaultFont();
            cellE.alignment = { horizontal: "center", vertical: "middle" };

            // Column F: Remarks
            const cellF = row.getCell(6);
            cellF.value = task.remarks || "Kerja";
            cellF.font = defaultFont();
            cellF.alignment = { vertical: "middle", wrapText: true };
          } else {
            // Attendance status is Sakit, Cuti, or Alfa
            const cellB = row.getCell(2);
            cellB.value = null;
            cellB.font = defaultFont();

            const cellC = row.getCell(3);
            cellC.value = "-";
            cellC.font = { name: "Calibri", size: 9, bold: true };
            cellC.alignment = { horizontal: "center", vertical: "middle" };

            const cellD = row.getCell(4);
            cellD.value = null;
            cellD.font = defaultFont();

            const cellE = row.getCell(5);
            cellE.value = 0;
            cellE.numFmt = "General";
            cellE.font = defaultFont();
            cellE.alignment = { horizontal: "center", vertical: "middle" };

            // Exactly "Sakit" or "Cuti" for COUNTIF formulas in rows 43 & 44
            const cellF = row.getCell(6);
            cellF.value = task.attendance_status;
            cellF.font = defaultFont();
            cellF.alignment = { vertical: "middle" };
          }
        } else {
          // Empty weekday
          const cellB = row.getCell(2);
          cellB.value = null;
          cellB.font = defaultFont();

          const cellC = row.getCell(3);
          cellC.value = "-";
          cellC.font = { name: "Calibri", size: 9, bold: true };
          cellC.alignment = { horizontal: "center", vertical: "middle" };

          const cellD = row.getCell(4);
          cellD.value = null;
          cellD.font = defaultFont();

          const cellE = row.getCell(5);
          cellE.value = null;
          cellE.numFmt = "General";
          cellE.font = defaultFont();

          const cellF = row.getCell(6);
          cellF.value = null;
          cellF.font = defaultFont();
        }
      }

      row.commit();
    });

    // CRITICAL: Rows 41-47 are left untouched to preserve formulas!

    // 6. Signature Injection
    if (settings.signature_image_path) {
      try {
        const cleanBase64 = settings.signature_image_path.replace(
          /^data:image\/\w+;base64,/,
          ""
        );
        const imageId = workbook.addImage({
          base64: cleanBase64,
          extension: "png",
        });
        // Employee signature area C50:E53 (under C49 "Tanda Tangan Pegawai")
        worksheet.addImage(imageId, "C50:E53");
      } catch (imgErr) {
        console.error("Failed to inject signature image:", imgErr);
      }
    }

    // Leave Cell F49 (Disetujui Oleh) completely blank

    // 7. Generate buffer and return file
    const buffer = await workbook.xlsx.writeBuffer();
    const safeName = (settings.consultant_name || "Consultant").replace(/[^a-zA-Z0-9_-]/g, "_");
    const filename = `Timesheet_${safeName}.xlsx`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Export failed";
    console.error("GET /api/export error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
