import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminUsername = (process.env.ADMIN_USERNAME || "admin")
    .trim()
    .toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.upsert({
    where: { username: adminUsername },
    update: {},
    create: {
      username: adminUsername,
      password_hash: passwordHash,
      role: "ADMIN",
    },
  });

  const adminSettings = await prisma.settings.findUnique({
    where: { user_id: admin.id },
  });

  if (!adminSettings) {
    await prisma.settings.create({
      data: {
        user_id: admin.id,
        consultant_name: "Lamda Richo Vanjaya Sumaryadi",
        position: "IT System Analyst - OCBC",
      },
    });
  }

  console.log(`Seed selesai. Admin: "${admin.username}" (id: ${admin.id})`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
