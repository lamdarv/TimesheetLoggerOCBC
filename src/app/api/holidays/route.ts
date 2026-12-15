import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

// GET /api/holidays -> Fetch all holidays, optionally filter by year
export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const year = searchParams.get("year");

    let whereClause = {};
    if (year) {
      const startDate = new Date(`${year}-01-01T00:00:00.000Z`);
      const endDate = new Date(`${year}-12-31T23:59:59.999Z`);
      whereClause = {
        date: {
          gte: startDate,
          lte: endDate,
        },
      };
    }

    const holidays = await prisma.holiday.findMany({
      where: whereClause,
      orderBy: {
        date: "asc",
      },
    });

    return NextResponse.json({ success: true, data: holidays });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch holidays";
    console.error("GET /api/holidays error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// POST /api/holidays -> Add custom holiday or sync national holidays
export async function POST(request: NextRequest) {
  const { errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();

    // Check if this is a sync request
    if (body.action === "sync") {
      const year = body.year || "2026";
      const targetYears = [year, (parseInt(year) + 1).toString()];

      let insertedCount = 0;

      try {
        const res = await fetch("https://raw.githubusercontent.com/guangrei/APIHariLibur_V2/main/calendar.json");
        if (res.ok) {
          const calendarData = await res.json();
          for (const [dateStr, info] of Object.entries(calendarData)) {
            const inf = info as { summary?: string[]; holiday?: boolean };
            // Check if year matches and is holiday
            const entryYear = dateStr.slice(0, 4);
            if (targetYears.includes(entryYear) && inf.holiday) {
              const holidayDate = new Date(`${dateStr}T00:00:00.000Z`);
              const holidayName = inf.summary?.[0] || "Hari Libur Nasional";

              await prisma.holiday.upsert({
                where: { date: holidayDate },
                update: {
                  name: holidayName,
                  type: "national",
                },
                create: {
                  date: holidayDate,
                  name: holidayName,
                  type: "national",
                },
              });
              insertedCount++;
            }
          }
        }
      } catch (syncErr) {
        console.warn("Public API fetch error, fallback to Nager:", syncErr);
        // Fallback to Nager.Date API
        for (const yr of targetYears) {
          try {
            const nagerRes = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${yr}/ID`);
            if (nagerRes.ok) {
              const items = await nagerRes.json();
              for (const item of items) {
                const holidayDate = new Date(`${item.date}T00:00:00.000Z`);
                await prisma.holiday.upsert({
                  where: { date: holidayDate },
                  update: {
                    name: item.localName || item.name,
                    type: "national",
                  },
                  create: {
                    date: holidayDate,
                    name: item.localName || item.name,
                    type: "national",
                  },
                });
                insertedCount++;
              }
            }
          } catch (e) {
            console.error(`Fallback failed for year ${yr}:`, e);
          }
        }
      }

      return NextResponse.json({
        success: true,
        message: `Berhasil sinkronisasi ${insertedCount} hari libur nasional!`,
        count: insertedCount,
      });
    }

    // Manual custom holiday addition
    const { date, name, description, type } = body;
    if (!date || !name) {
      return NextResponse.json(
        { success: false, error: "Tanggal dan Nama Hari Libur wajib diisi." },
        { status: 400 }
      );
    }

    const holidayDate = new Date(`${date}T00:00:00.000Z`);

    const holiday = await prisma.holiday.upsert({
      where: { date: holidayDate },
      update: {
        name,
        type: type || "custom",
        description: description || null,
      },
      create: {
        date: holidayDate,
        name,
        type: type || "custom",
        description: description || null,
      },
    });

    return NextResponse.json({ success: true, data: holiday });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to save holiday";
    console.error("POST /api/holidays error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

// DELETE /api/holidays?id=... -> Delete a holiday
export async function DELETE(request: NextRequest) {
  const { errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID hari libur diperlukan." },
        { status: 400 }
      );
    }

    await prisma.holiday.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Hari libur berhasil dihapus." });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to delete holiday";
    console.error("DELETE /api/holidays error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
