import { v } from 'convex/values';
import { mutation, type MutationCtx } from './_generated/server';
import { requireHouseMember } from './houseAuth';

export const DEMO_MAX_HOUSES_PER_DAY = 50;
export const DEMO_MAX_SARVAM_CALLS_PER_HOUSE = 25;
export const DEMO_MAX_SARVAM_CALLS_PER_DAY = 300;
export const DEMO_MAX_MESSAGE_CHARS = 240;
export const DEMO_MAX_MEMORIES_PER_HOUSE = 8;

export function getUtcDayKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

/**
 * Atomically checks and reserves one slot toward the daily demo house limit.
 * Safe under concurrent mutations because Convex serializes conflicting writes.
 */
export async function reserveDailyDemoHouseSlot(ctx: MutationCtx): Promise<boolean> {
  const dayKey = getUtcDayKey();
  const row = await ctx.db
    .query('demoDailyLimits')
    .withIndex('by_dayKey', (q) => q.eq('dayKey', dayKey))
    .first();

  if (row) {
    if (row.housesCreated >= DEMO_MAX_HOUSES_PER_DAY) {
      return false;
    }
    await ctx.db.patch(row._id, {
      housesCreated: row.housesCreated + 1,
    });
    return true;
  }

  await ctx.db.insert('demoDailyLimits', {
    dayKey,
    housesCreated: 1,
    sarvamCalls: 0,
  });
  return true;
}

/**
 * Atomically reserves Sarvam API call quota for demo houses only.
 * Real accounts bypass limits immediately with no writes.
 */
export const consumeDemoSarvamQuota = mutation({
  args: {
    units: v.optional(v.union(v.literal(1), v.literal(2))),
  },
  returns: v.union(
    v.object({
      allowed: v.literal(true),
      isDemo: v.literal(false),
    }),
    v.object({
      allowed: v.literal(true),
      isDemo: v.literal(true),
      remainingForHouse: v.number(),
    }),
    v.object({
      allowed: v.literal(false),
      isDemo: v.literal(true),
      reason: v.union(v.literal('HOUSE_LIMIT'), v.literal('DAILY_LIMIT')),
    }),
  ),
  handler: async (ctx, args) => {
    const { houseId, house } = await requireHouseMember(ctx);
    if (!house.isDemo) {
      return { allowed: true as const, isDemo: false as const };
    }

    const units = args.units ?? 1;
    const usedForHouse = house.demoSarvamCalls ?? 0;
    if (usedForHouse + units > DEMO_MAX_SARVAM_CALLS_PER_HOUSE) {
      return {
        allowed: false as const,
        isDemo: true as const,
        reason: 'HOUSE_LIMIT' as const,
      };
    }

    const dayKey = getUtcDayKey();
    const dailyRow = await ctx.db
      .query('demoDailyLimits')
      .withIndex('by_dayKey', (q) => q.eq('dayKey', dayKey))
      .first();

    const usedToday = dailyRow?.sarvamCalls ?? 0;
    if (usedToday + units > DEMO_MAX_SARVAM_CALLS_PER_DAY) {
      return {
        allowed: false as const,
        isDemo: true as const,
        reason: 'DAILY_LIMIT' as const,
      };
    }

    const nextHouseCalls = usedForHouse + units;
    await ctx.db.patch(houseId, { demoSarvamCalls: nextHouseCalls });

    if (dailyRow) {
      await ctx.db.patch(dailyRow._id, { sarvamCalls: usedToday + units });
    } else {
      await ctx.db.insert('demoDailyLimits', {
        dayKey,
        housesCreated: 0,
        sarvamCalls: units,
      });
    }

    return {
      allowed: true as const,
      isDemo: true as const,
      remainingForHouse: Math.max(0, DEMO_MAX_SARVAM_CALLS_PER_HOUSE - nextHouseCalls),
    };
  },
});
