import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUserId, unauthorized } from "@/lib/auth";
import { bookFor, rewardQuota } from "@/lib/rewardStore";
import { storedSuggestions } from "@/lib/cardSuggestions";

export async function GET(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const c = await db();
  const [book, quota, suggestions] = await Promise.all([
    bookFor(c.execute, userId),
    rewardQuota(c.execute, userId),
    storedSuggestions(c.execute, userId),
  ]);
  return NextResponse.json({ book, quota, suggestions }, { headers: { "Cache-Control": "no-store" } });
}
