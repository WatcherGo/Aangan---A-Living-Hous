import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_CODE_LENGTH = 6;

function generateInviteCode(): string {
  const bytes = new Uint8Array(INVITE_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return code;
}

export const getMyHouse = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      houseId: v.id('houses'),
      name: v.string(),
      inviteCode: v.string(),
      role: v.union(v.literal('owner'), v.literal('member')),
      username: v.union(v.null(), v.string()),
      isDemo: v.boolean(),
      demoSarvamCalls: v.number(),
    }),
  ),
  handler: async (ctx) => {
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

    const user = await ctx.db.get(userId);
    return {
      houseId: house._id,
      name: house.name,
      inviteCode: house.inviteCode,
      role: membership.role,
      username: user?.username ?? null,
      isDemo: Boolean(house.isDemo),
      demoSarvamCalls: house.demoSarvamCalls ?? 0,
    };
  },
});

export const createHouse = mutation({
  args: {
    name: v.string(),
  },
  returns: v.object({
    houseId: v.id('houses'),
    name: v.string(),
    inviteCode: v.string(),
    role: v.literal('owner'),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      throw new ConvexError('Please sign in first.');
    }

    const existingMembership = await ctx.db
      .query('houseMembers')
      .withIndex('by_userId', (q) => q.eq('userId', userId))
      .first();
    if (existingMembership) {
      throw new ConvexError('You already belong to a house.');
    }

    const trimmedName = args.name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 40) {
      throw new ConvexError('House name must be 2 to 40 characters.');
    }

    let inviteCode = '';
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = generateInviteCode();
      const collision = await ctx.db
        .query('houses')
        .withIndex('by_inviteCode', (q) => q.eq('inviteCode', candidate))
        .first();
      if (!collision) {
        inviteCode = candidate;
        break;
      }
    }

    if (!inviteCode) {
      throw new ConvexError('Could not generate a unique invite code. Please try again.');
    }

    const now = Date.now();
    const houseId = await ctx.db.insert('houses', {
      name: trimmedName,
      inviteCode,
      createdBy: userId,
      createdAt: now,
    });

    await ctx.db.insert('houseMembers', {
      houseId,
      userId,
      role: 'owner',
      joinedAt: now,
    });

    return {
      houseId,
      name: trimmedName,
      inviteCode,
      role: 'owner' as const,
    };
  },
});

export const joinHouse = mutation({
  args: {
    inviteCode: v.string(),
  },
  returns: v.object({
    houseId: v.id('houses'),
    name: v.string(),
    inviteCode: v.string(),
    role: v.union(v.literal('owner'), v.literal('member')),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      throw new ConvexError('Please sign in first.');
    }

    const normalizedCode = args.inviteCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (normalizedCode.length < 4 || normalizedCode.length > 12) {
      throw new ConvexError('Enter a valid invite code.');
    }

    const house = await ctx.db
      .query('houses')
      .withIndex('by_inviteCode', (q) => q.eq('inviteCode', normalizedCode))
      .first();

    if (!house) {
      throw new ConvexError('No house found for that invite code.');
    }
    if (house.isDemo) {
      throw new ConvexError('Demo houses are private to one visitor.');
    }

    const existingMembership = await ctx.db
      .query('houseMembers')
      .withIndex('by_userId', (q) => q.eq('userId', userId))
      .first();

    if (existingMembership) {
      if (existingMembership.houseId === house._id) {
        return {
          houseId: house._id,
          name: house.name,
          inviteCode: house.inviteCode,
          role: existingMembership.role,
        };
      }
      throw new ConvexError('You already belong to another house.');
    }

    await ctx.db.insert('houseMembers', {
      houseId: house._id,
      userId,
      role: 'member',
      joinedAt: Date.now(),
    });

    return {
      houseId: house._id,
      name: house.name,
      inviteCode: house.inviteCode,
      role: 'member' as const,
    };
  },
});
