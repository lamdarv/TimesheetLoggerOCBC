import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    let settings = await prisma.settings.findUnique({
      where: { id: "1" },
    });

    if (!settings) {
      settings = {
        id: "1",
        consultant_name: "Lamda Richo Vanjaya Sumaryadi",
        position: "IT System Analyst - OCBC",
        signature_image_path: null,
      };
    }

    return NextResponse.json({ success: true, data: settings });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch settings";
    console.error("GET /api/settings error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { consultant_name, position, signature_image_path } = body;

    const updatedSettings = await prisma.settings.upsert({
      where: { id: "1" },
      update: {
        ...(consultant_name !== undefined && { consultant_name }),
        ...(position !== undefined && { position }),
        ...(signature_image_path !== undefined && { signature_image_path }),
      },
      create: {
        id: "1",
        consultant_name: consultant_name || "Lamda Richo Vanjaya Sumaryadi",
        position: position || "IT System Analyst - OCBC",
        signature_image_path: signature_image_path || null,
      },
    });

    return NextResponse.json({ success: true, data: updatedSettings });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update settings";
    console.error("POST /api/settings error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
