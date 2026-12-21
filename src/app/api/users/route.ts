import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireAdmin } from "@/lib/auth";
import { ensureDefaultNoteLabels } from "@/lib/note-labels";

export async function GET() {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const users = await prisma.user.findMany({
      orderBy: { created_at: "asc" },
      select: {
        id: true,
        username: true,
        role: true,
        created_at: true,
        settings: {
          select: {
            consultant_name: true,
            position: true,
          },
        },
      },
    });

    return NextResponse.json({ success: true, data: users });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal memuat daftar user";
    console.error("GET /api/users error:", error);
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = await request.json();
    const rawUsername = typeof body.username === "string" ? body.username : "";
    const password = typeof body.password === "string" ? body.password : "";
    const consultantName =
      typeof body.consultant_name === "string"
        ? body.consultant_name.trim()
        : "";
    const position =
      typeof body.position === "string" && body.position.trim()
        ? body.position.trim()
        : "IT System Analyst - OCBC";
    const role = body.role === "ADMIN" ? "ADMIN" : "USER";

    const username = rawUsername.trim().toLowerCase();

    if (!username || !password || !consultantName) {
      return NextResponse.json(
        {
          success: false,
          error: "Username, password, dan nama lengkap konsultan wajib diisi.",
        },
        { status: 400 }
      );
    }

    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Username harus 3–32 karakter (huruf, angka, titik, garis bawah, atau strip).",
        },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        {
          success: false,
          error: "Password minimal 6 karakter.",
        },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
      return NextResponse.json(
        { success: false, error: `Username "${username}" sudah terdaftar.` },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    const created = await prisma.user.create({
      data: {
        username,
        password_hash: passwordHash,
        role,
        settings: {
          create: {
            consultant_name: consultantName,
            position,
          },
        },
      },
      select: {
        id: true,
        username: true,
        role: true,
        created_at: true,
        settings: {
          select: {
            consultant_name: true,
            position: true,
          },
        },
      },
    });

    await ensureDefaultNoteLabels(created.id);

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal membuat user baru";
    console.error("POST /api/users error:", error);
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
