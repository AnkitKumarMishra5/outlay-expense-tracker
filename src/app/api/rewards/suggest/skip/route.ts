import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUserId, unauthorized } from "@/lib/auth";
import { clip } from "@/lib/rewards";
import { SEED_BOOK } from "@/lib/rewardBook";
import { skipCard } from "@/lib/cardSuggestions";

/** Never suggest this card again. */
export async function POST(req: NextRequest) {
  const userId = await currentUserId(req);
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const name = clip(body.name, 60);
  if (!name) return NextResponse.json({ error: "Which card?" }, { status: 400 });
  const c = await db();
  const suggestions = await skipCard(c.execute, userId, name, JSON.stringify(SEED_BOOK));
  return NextResponse.json({ suggestions });
}
