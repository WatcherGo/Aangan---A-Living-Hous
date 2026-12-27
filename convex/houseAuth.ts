import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx, QueryCtx } from './_generated/server';

export interface HouseMemberContext {
  userId: Id<'users'>;
  houseId: Id<'houses'>;
  house: Doc<'houses'>;
  membership: Doc<'houseMembers'>;
}

export async function getHouseMemberOrNull(
  ctx: QueryCtx | MutationCtx,
): Promise<HouseMemberContext | null> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) {
    return null;
  }

  const membership = await ctx.db
    .query('houseMembers')
    .withIndex('by_userId', (q) => q.eq('userId', userId))
    .first();

  if (!membership) {
    return null;
  }

  const house = await ctx.db.get(membership.houseId);
  if (!house) {
    return null;
  }

  return {
    userId,
    houseId: house._id,
    house,
    membership,
  };
}

export async function requireHouseMember(
  ctx: QueryCtx | MutationCtx,
): Promise<HouseMemberContext> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) {
    throw new ConvexError('Please sign in first.');
  }

  const membership = await ctx.db
    .query('houseMembers')
    .withIndex('by_userId', (q) => q.eq('userId', userId))
    .first();

  if (!membership) {
    throw new ConvexError('Please join or create a house first.');
  }

  const house = await ctx.db.get(membership.houseId);
  if (!house) {
    throw new ConvexError('House not found.');
  }

  return {
    userId,
    houseId: house._id,
    house,
    membership,
  };
}
