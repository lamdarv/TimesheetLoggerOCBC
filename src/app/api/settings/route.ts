import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";

export async function GET() {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  try {
    let settings = await prisma.settings.findUnique({
      where: { user_id: user.id },
    });

    if (!settings) {
      settings = await prisma.settings.create({
        data: {
          user_id: user.id,
          consultant_name: user.username,
          position: "IT System Analyst - OCBC",
          signature_image_path: null,
        },
      });
    }

    return NextResponse.json({ success: true, data: settings });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch settings";
    console.error("GET /api/settings error:", error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const { user, errorResponse } = await requireAuth();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const { consultant_name, position, signature_image_path } = body;

    const updatedSettings = await prisma.settings.upsert({
      where: { user_id: user.id },
      update: {
        ...(consultant_name !== undefined && { consultant_name }),
        ...(position !== undefined && { position }),
        ...(signature_image_path !== undefined && { signature_image_path }),
      },
      create: {
        user_id: user.id,
        consultant_name: consultant_name || user.username,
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
