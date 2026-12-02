import { config } from "../config/index.js";
import { prisma } from "../infrastructure/prisma.js";
import { logger } from "../infrastructure/logger.js";

/** Promote allowlisted Google owner emails to admin (idempotent). */
export async function promoteGoogleAdmins() {
  const emails = config.googleAdminEmails;
  if (emails.length === 0) return { promoted: 0 };

  const result = await prisma.adminUser.updateMany({
    where: {
      email: { in: emails },
      role: { not: "admin" },
    },
    data: { role: "admin" },
  });

  if (result.count > 0) {
    logger.info({ count: result.count, emails }, "Promoted Google admin emails");
  }

  return { promoted: result.count };
}
