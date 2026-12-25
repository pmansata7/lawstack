import "server-only";

import { prisma } from "@/lib/prisma";

export interface UserGranolaStatus {
  configured: boolean;
  updatedAt: string | null;
}

export async function getUserGranolaApiKey(
  userId: string,
): Promise<string | null> {
  const row = await prisma.userIntegration.findUnique({
    where: { userId },
    select: { granolaApiKey: true },
  });
  const trimmed = row?.granolaApiKey?.trim();
  return trimmed ? trimmed : null;
}

export async function getUserGranolaStatus(
  userId: string,
): Promise<UserGranolaStatus> {
  const row = await prisma.userIntegration.findUnique({
    where: { userId },
    select: { granolaApiKey: true, updatedAt: true },
  });
  return {
    configured: Boolean(row?.granolaApiKey?.trim()),
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

export async function saveUserGranolaApiKey(
  userId: string,
  apiKey: string,
): Promise<UserGranolaStatus> {
  const trimmed = apiKey.trim();
  const updated = await prisma.userIntegration.upsert({
    where: { userId },
    create: {
      userId,
      granolaApiKey: trimmed,
    },
    update: {
      granolaApiKey: trimmed,
    },
    select: {
      granolaApiKey: true,
      updatedAt: true,
    },
  });

  return {
    configured: Boolean(updated.granolaApiKey?.trim()),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function clearUserGranolaApiKey(
  userId: string,
): Promise<UserGranolaStatus> {
  const existing = await prisma.userIntegration.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!existing) {
    return { configured: false, updatedAt: null };
  }

  const updated = await prisma.userIntegration.update({
    where: { userId },
    data: { granolaApiKey: null },
    select: { updatedAt: true },
  });

  return {
    configured: false,
    updatedAt: updated.updatedAt.toISOString(),
  };
}
