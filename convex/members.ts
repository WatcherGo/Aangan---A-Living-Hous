import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { getHouseMemberOrNull, requireHouseMember } from './houseAuth';

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;
const ALLOWED_LANGUAGE_CODES = new Set([
  'en-IN',
  'hi-IN',
  'bn-IN',
  'ta-IN',
  'te-IN',
  'kn-IN',
  'ml-IN',
  'mr-IN',
  'gu-IN',
  'pa-IN',
  'od-IN',
]);

const DEFAULT_ROOM_COLORS = {
  wall: '#F2E5C6',
  wallCap: '#DDD0AE',
  rugBorder: '#9A2E22',
  rugCenter: '#D9822B',
  rugSolid: '#C97B2A',
  rugCheckerAlt: '#9A2E22',
};

const roomColorsValidator = v.object({
  wall: v.string(),
  wallCap: v.string(),
  rugBorder: v.string(),
  rugCenter: v.string(),
  rugSolid: v.string(),
  rugCheckerAlt: v.string(),
});

const traitsValidator = v.object({
  gender: v.union(v.literal('man'), v.literal('woman')),
  height: v.union(v.literal('short'), v.literal('medium'), v.literal('tall')),
  faceShape: v.union(v.literal('round'), v.literal('oval'), v.literal('square')),
  hairStyle: v.union(v.literal('short'), v.literal('long'), v.literal('bun')),
  hairColor: v.string(),
  skinTone: v.string(),
  outfitStyle: v.union(
    v.literal('saree'),
    v.literal('kurti'),
    v.literal('kurta'),
    v.literal('shirt-pants'),
  ),
  dressColor: v.string(),
});

const memberInputValidator = v.object({
  id: v.string(),
  name: v.string(),
  relation: v.string(),
  badgeColor: v.string(),
  kind: v.union(v.literal('human'), v.literal('pet')),
  defaultLanguageCode: v.string(),
  voiceSpeaker: v.union(v.literal('priya'), v.literal('shubh')),
  roomColors: v.optional(roomColorsValidator),
  phoneNumber: v.optional(v.string()),
  lastCalledAt: v.optional(v.number()),
});

const E164_PHONE_RE = /^\+[1-9]\d{6,14}$/;

function sanitizePhoneNumberPatch(
  raw: string | undefined,
): { provided: false } | { provided: true; value: string | undefined } {
  if (raw === undefined) {
    return { provided: false };
  }
  const compact = raw.replace(/[\s().-]+/g, '');
  if (!compact) {
    return { provided: true, value: undefined };
  }
  if (!E164_PHONE_RE.test(compact)) {
    throw new ConvexError('Enter a valid phone number with country code, e.g. +919876543210.');
  }
  return { provided: true, value: compact };
}

const DEFAULT_CHARACTER_X = 0.05;
const DEFAULT_CHARACTER_Z = 0.15;

const memberLocationValidator = v.object({
  memberId: v.string(),
  roomId: v.string(),
  x: v.number(),
  z: v.number(),
});

function clampFloorCoord(
  rawX: number,
  rawZ: number,
  isLivingRoom: boolean,
): { x: number; z: number } {
  let cx = Math.max(-2.38, Math.min(2.42, rawX));
  let cz = Math.max(-2.18, Math.min(2.42, rawZ));

  for (let pass = 0; pass < 2; pass++) {
    cx = Math.max(-2.38, Math.min(2.42, cx));
    cz = Math.max(-2.18, Math.min(2.42, cz));

    if (cx < -1.0 && cz < -1.05) {
      if (-1.0 - cx < -1.05 - cz) cx = -1.0;
      else cz = -1.05;
    }
    if (isLivingRoom && cx < -1.06 && cz > 1.52) {
      if (-1.06 - cx < cz - 1.52) cx = -1.06;
      else cz = 1.52;
    }
    if (cx > 1.38 && cz > 1.38) {
      if (cx - 1.38 < cz - 1.38) cx = 1.38;
      else cz = 1.38;
    }
    if (cx > 0.72 && cz > 1.75) {
      if (cx - 0.72 < cz - 1.75) cx = 0.72;
      else cz = 1.75;
    }
    if (cz < -2.12 && cx > -1.15 && cx < 1.78) {
      cz = -2.12;
    }
    if (cx > 1.82 && cz < -1.82) {
      if (cx - 1.82 < -1.82 - cz) cx = 1.82;
      else cz = -1.82;
    }
  }

  return {
    x: Math.round(cx * 1000) / 1000,
    z: Math.round(cz * 1000) / 1000,
  };
}

function sanitizeHex(raw: string, fallback: string): string {
  const trimmed = raw.trim().toUpperCase();
  return HEX_RE.test(trimmed) ? trimmed : fallback;
}

function sanitizeMemberId(raw: string): string {
  const id = raw.trim().slice(0, 48);
  if (!id || id === 'living-room' || id === 'pet') {
    throw new ConvexError('Invalid family member ID.');
  }
  return id;
}

function sanitizeRoomColors(raw?: {
  wall: string;
  wallCap: string;
  rugBorder: string;
  rugCenter: string;
  rugSolid: string;
  rugCheckerAlt: string;
}) {
  if (!raw) return DEFAULT_ROOM_COLORS;
  return {
    wall: sanitizeHex(raw.wall, DEFAULT_ROOM_COLORS.wall),
    wallCap: sanitizeHex(raw.wallCap, DEFAULT_ROOM_COLORS.wallCap),
    rugBorder: sanitizeHex(raw.rugBorder, DEFAULT_ROOM_COLORS.rugBorder),
    rugCenter: sanitizeHex(raw.rugCenter, DEFAULT_ROOM_COLORS.rugCenter),
    rugSolid: sanitizeHex(raw.rugSolid, DEFAULT_ROOM_COLORS.rugSolid),
    rugCheckerAlt: sanitizeHex(raw.rugCheckerAlt, DEFAULT_ROOM_COLORS.rugCheckerAlt),
  };
}

function sanitizeMemberInput(raw: {
  id: string;
  name: string;
  relation: string;
  badgeColor: string;
  kind: 'human' | 'pet';
  defaultLanguageCode: string;
  voiceSpeaker: 'priya' | 'shubh';
  roomColors?: {
    wall: string;
    wallCap: string;
    rugBorder: string;
    rugCenter: string;
    rugSolid: string;
    rugCheckerAlt: string;
  };
  phoneNumber?: string;
  lastCalledAt?: number;
}) {
  const memberId = sanitizeMemberId(raw.id);
  const name = raw.name.trim().slice(0, 32);
  const relation = raw.relation.trim().slice(0, 32);
  if (!name) {
    throw new ConvexError('Enter a member name.');
  }
  if (!relation) {
    throw new ConvexError('Enter a member relation.');
  }
  const defaultLanguageCode = ALLOWED_LANGUAGE_CODES.has(raw.defaultLanguageCode)
    ? raw.defaultLanguageCode
    : 'en-IN';
  const phonePatch = sanitizePhoneNumberPatch(raw.phoneNumber);

  return {
    memberId,
    name,
    relation,
    badgeColor: sanitizeHex(raw.badgeColor, '#D9822B'),
    kind: 'human' as const,
    defaultLanguageCode,
    voiceSpeaker: raw.voiceSpeaker,
    roomColors: sanitizeRoomColors(raw.roomColors),
    phonePatch,
  };
}

function sanitizeTraitsInput(raw: {
  gender: 'man' | 'woman';
  height: 'short' | 'medium' | 'tall';
  faceShape: 'round' | 'oval' | 'square';
  hairStyle: 'short' | 'long' | 'bun';
  hairColor: string;
  skinTone: string;
  outfitStyle: 'saree' | 'kurti' | 'kurta' | 'shirt-pants';
  dressColor: string;
}) {
  const outfitStyle =
    raw.gender === 'woman'
      ? raw.outfitStyle === 'saree' || raw.outfitStyle === 'kurti'
        ? raw.outfitStyle
        : 'saree'
      : raw.outfitStyle === 'kurta' || raw.outfitStyle === 'shirt-pants'
        ? raw.outfitStyle
        : 'kurta';

  return {
    gender: raw.gender,
    height: raw.height,
    faceShape: raw.faceShape,
    hairStyle: raw.hairStyle,
    hairColor: sanitizeHex(raw.hairColor, '#1D1B18'),
    skinTone: sanitizeHex(raw.skinTone, '#D9A478'),
    outfitStyle,
    dressColor: sanitizeHex(raw.dressColor, '#C65A45'),
  };
}

export const getHouseState = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      members: v.array(memberInputValidator),
      avatars: v.array(
        v.object({
          memberId: v.string(),
          traits: traitsValidator,
        }),
      ),
      claimedMemberId: v.union(v.null(), v.string()),
      claimedMemberIds: v.array(v.string()),
      myRole: v.union(v.literal('owner'), v.literal('member')),
      tourCompleted: v.boolean(),
      locations: v.array(memberLocationValidator),
    }),
  ),
  handler: async (ctx) => {
    const houseCtx = await getHouseMemberOrNull(ctx);
    if (!houseCtx) {
      return null;
    }
    const { houseId, membership } = houseCtx;

    const [memberDocs, avatarDocs, houseMemberDocs, locationDocs] = await Promise.all([
      ctx.db
        .query('familyMembers')
        .withIndex('by_houseId', (q) => q.eq('houseId', houseId))
        .collect(),
      ctx.db
        .query('humanAvatars')
        .withIndex('by_houseId', (q) => q.eq('houseId', houseId))
        .collect(),
      ctx.db
        .query('houseMembers')
        .withIndex('by_houseId', (q) => q.eq('houseId', houseId))
        .collect(),
      ctx.db
        .query('memberLocations')
        .withIndex('by_houseId', (q) => q.eq('houseId', houseId))
        .collect(),
    ]);

    memberDocs.sort((a, b) => a._creationTime - b._creationTime);
    const validMemberIds = new Set(memberDocs.map((doc) => doc.memberId));

    const locationByMemberId = new Map<string, (typeof locationDocs)[number]>();
    for (const loc of locationDocs) {
      if (validMemberIds.has(loc.memberId)) {
        locationByMemberId.set(loc.memberId, loc);
      }
    }

    const claimedMemberIds: string[] = [];
    for (const row of houseMemberDocs) {
      if (row.claimedMemberId && validMemberIds.has(row.claimedMemberId)) {
        claimedMemberIds.push(row.claimedMemberId);
      }
    }

    const myClaimedMemberId =
      membership.claimedMemberId && validMemberIds.has(membership.claimedMemberId)
        ? membership.claimedMemberId
        : null;

    return {
      members: memberDocs.map((doc) => ({
        id: doc.memberId,
        name: doc.name,
        relation: doc.relation,
        badgeColor: doc.badgeColor,
        kind: doc.kind,
        defaultLanguageCode: doc.defaultLanguageCode,
        voiceSpeaker: doc.voiceSpeaker,
        ...(doc.roomColors ? { roomColors: doc.roomColors } : {}),
        ...(!houseCtx.house.isDemo && doc.phoneNumber ? { phoneNumber: doc.phoneNumber } : {}),
        ...(doc.lastCalledAt !== undefined ? { lastCalledAt: doc.lastCalledAt } : {}),
      })),
      avatars: avatarDocs
        .filter((doc) => validMemberIds.has(doc.memberId))
        .map((doc) => ({
          memberId: doc.memberId,
          traits: doc.traits,
        })),
      claimedMemberId: myClaimedMemberId,
      claimedMemberIds,
      myRole: membership.role,
      tourCompleted: Boolean(membership.tourCompletedAt),
      locations: memberDocs.map((doc) => {
        const saved = locationByMemberId.get(doc.memberId);
        const roomValid =
          saved && (saved.roomId === 'living-room' || validMemberIds.has(saved.roomId));
        if (saved && roomValid && Number.isFinite(saved.x) && Number.isFinite(saved.z)) {
          const clamped = clampFloorCoord(
            saved.x,
            saved.z,
            saved.roomId === 'living-room',
          );
          return {
            memberId: doc.memberId,
            roomId: saved.roomId,
            x: clamped.x,
            z: clamped.z,
          };
        }
        return {
          memberId: doc.memberId,
          roomId: doc.memberId,
          x: DEFAULT_CHARACTER_X,
          z: DEFAULT_CHARACTER_Z,
        };
      }),
    };
  },
});

export const completeHouseOnboarding = mutation({
  args: {
    entries: v.array(
      v.object({
        member: memberInputValidator,
        traits: v.optional(traitsValidator),
      }),
    ),
  },
  returns: v.object({
    seeded: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const { houseId, house, membership } = await requireHouseMember(ctx);
    if (membership.role !== 'owner') {
      throw new ConvexError('Only the house owner can set up initial family members.');
    }

    const existing = await ctx.db
      .query('familyMembers')
      .withIndex('by_houseId', (q) => q.eq('houseId', houseId))
      .first();

    if (existing) {
      return { seeded: false };
    }

    if (args.entries.length === 0 || args.entries.length > 10) {
      throw new ConvexError('Provide between 1 and 10 initial family members.');
    }

    const now = Date.now();
    const seenIds = new Set<string>();

    for (const entry of args.entries) {
      const { phonePatch, ...memberFields } = sanitizeMemberInput(entry.member);
      if (house.isDemo && phonePatch.provided && phonePatch.value) {
        throw new ConvexError('Phone numbers are disabled in demo houses.');
      }
      if (seenIds.has(memberFields.memberId)) {
        continue;
      }
      seenIds.add(memberFields.memberId);

      await ctx.db.insert('familyMembers', {
        houseId,
        ...memberFields,
        ...(phonePatch.provided && phonePatch.value
          ? { phoneNumber: phonePatch.value }
          : {}),
        updatedAt: now,
      });

      if (entry.traits) {
        const cleanTraits = sanitizeTraitsInput(entry.traits);
        await ctx.db.insert('humanAvatars', {
          houseId,
          memberId: entry.member.id.trim().slice(0, 48),
          traits: cleanTraits,
          updatedAt: now,
        });
      }
    }

    return { seeded: true };
  },
});

export const claimMember = mutation({
  args: {
    memberId: v.string(),
  },
  returns: v.string(),
  handler: async (ctx, args) => {
    const { houseId, membership } = await requireHouseMember(ctx);
    const memberId = sanitizeMemberId(args.memberId);

    if (
      membership.role !== 'owner' &&
      membership.claimedMemberId &&
      membership.claimedMemberId !== memberId
    ) {
      const currentClaimedId = membership.claimedMemberId;
      const currentClaimedMember = await ctx.db
        .query('familyMembers')
        .withIndex('by_houseId_memberId', (q) =>
          q.eq('houseId', houseId).eq('memberId', currentClaimedId),
        )
        .first();
      if (currentClaimedMember) {
        throw new ConvexError('You have already claimed a character in this house.');
      }
    }

    const targetMember = await ctx.db
      .query('familyMembers')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', memberId),
      )
      .first();

    if (!targetMember) {
      throw new ConvexError('That family member is no longer in this house.');
    }

    const existingClaimRows = await ctx.db
      .query('houseMembers')
      .withIndex('by_houseId_claimedMemberId', (q) =>
        q.eq('houseId', houseId).eq('claimedMemberId', memberId),
      )
      .collect();

    const claimedByOther = existingClaimRows.some((row) => row._id !== membership._id);
    if (claimedByOther) {
      throw new ConvexError('That family member is already claimed by another account.');
    }

    if (membership.claimedMemberId !== memberId) {
      await ctx.db.patch(membership._id, { claimedMemberId: memberId });
    }

    return memberId;
  },
});

export const saveAndClaimMember = mutation({
  args: {
    member: memberInputValidator,
    traits: traitsValidator,
  },
  returns: v.string(),
  handler: async (ctx, args) => {
    const { houseId, house, membership } = await requireHouseMember(ctx);
    const { phonePatch: newPhonePatch, ...cleanMember } = sanitizeMemberInput(args.member);
    if (house.isDemo && newPhonePatch.provided && newPhonePatch.value) {
      throw new ConvexError('Phone numbers are disabled in demo houses.');
    }
    const cleanTraits = sanitizeTraitsInput(args.traits);
    const isOwner = membership.role === 'owner';
    const now = Date.now();

    if (
      !isOwner &&
      membership.claimedMemberId &&
      membership.claimedMemberId !== cleanMember.memberId
    ) {
      const currentClaimedId = membership.claimedMemberId;
      const currentClaimedMember = await ctx.db
        .query('familyMembers')
        .withIndex('by_houseId_memberId', (q) =>
          q.eq('houseId', houseId).eq('memberId', currentClaimedId),
        )
        .first();
      if (currentClaimedMember) {
        throw new ConvexError('You have already claimed a character in this house.');
      }
    }

    const existingClaimRows = await ctx.db
      .query('houseMembers')
      .withIndex('by_houseId_claimedMemberId', (q) =>
        q.eq('houseId', houseId).eq('claimedMemberId', cleanMember.memberId),
      )
      .collect();

    if (existingClaimRows.some((row) => row._id !== membership._id)) {
      throw new ConvexError('That family member is already claimed by another account.');
    }

    const existingMember = await ctx.db
      .query('familyMembers')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', cleanMember.memberId),
      )
      .first();

    if (existingMember) {
      await ctx.db.patch(existingMember._id, {
        name: cleanMember.name,
        defaultLanguageCode: cleanMember.defaultLanguageCode,
        voiceSpeaker: cleanMember.voiceSpeaker,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert('familyMembers', {
        houseId,
        ...cleanMember,
        ...(newPhonePatch.provided && newPhonePatch.value
          ? { phoneNumber: newPhonePatch.value }
          : {}),
        updatedAt: now,
      });
    }

    const existingAvatar = await ctx.db
      .query('humanAvatars')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', cleanMember.memberId),
      )
      .first();

    if (existingAvatar) {
      await ctx.db.patch(existingAvatar._id, {
        traits: cleanTraits,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert('humanAvatars', {
        houseId,
        memberId: cleanMember.memberId,
        traits: cleanTraits,
        updatedAt: now,
      });
    }

    if (membership.claimedMemberId !== cleanMember.memberId) {
      await ctx.db.patch(membership._id, { claimedMemberId: cleanMember.memberId });
    }

    return cleanMember.memberId;
  },
});

export const upsertMember = mutation({
  args: {
    member: memberInputValidator,
    starterTraits: v.optional(traitsValidator),
    claimAfterSave: v.optional(v.boolean()),
  },
  returns: memberInputValidator,
  handler: async (ctx, args) => {
    const { houseId, house, membership } = await requireHouseMember(ctx);
    const isOwner = membership.role === 'owner';
    const { phonePatch, ...clean } = sanitizeMemberInput(args.member);
    if (house.isDemo && phonePatch.provided && phonePatch.value) {
      throw new ConvexError('Phone numbers are disabled in demo houses.');
    }
    const now = Date.now();

    const existing = await ctx.db
      .query('familyMembers')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', clean.memberId),
      )
      .first();

    let savedPhoneNumber: string | undefined;

    if (existing) {
      if (!isOwner && membership.claimedMemberId !== clean.memberId) {
        throw new ConvexError('You can only edit your own character.');
      }

      savedPhoneNumber = phonePatch.provided ? phonePatch.value : existing.phoneNumber;

      await ctx.db.patch(existing._id, {
        name: clean.name,
        relation: clean.relation,
        badgeColor: clean.badgeColor,
        kind: clean.kind,
        defaultLanguageCode: clean.defaultLanguageCode,
        voiceSpeaker: clean.voiceSpeaker,
        roomColors: clean.roomColors,
        ...(phonePatch.provided ? { phoneNumber: phonePatch.value } : {}),
        updatedAt: now,
      });
    } else {
      if (!isOwner) {
        if (!args.claimAfterSave) {
          throw new ConvexError('Only the house owner can add other family members.');
        }
        if (membership.claimedMemberId) {
          const currentClaimedId = membership.claimedMemberId;
          const alreadyClaimedMember = await ctx.db
            .query('familyMembers')
            .withIndex('by_houseId_memberId', (q) =>
              q.eq('houseId', houseId).eq('memberId', currentClaimedId),
            )
            .first();
          if (alreadyClaimedMember) {
            throw new ConvexError('You can only add or claim one character.');
          }
        }
      }

      savedPhoneNumber = phonePatch.provided ? phonePatch.value : undefined;

      await ctx.db.insert('familyMembers', {
        houseId,
        ...clean,
        ...(savedPhoneNumber ? { phoneNumber: savedPhoneNumber } : {}),
        updatedAt: now,
      });

      if (args.starterTraits) {
        const existingAvatar = await ctx.db
          .query('humanAvatars')
          .withIndex('by_houseId_memberId', (q) =>
            q.eq('houseId', houseId).eq('memberId', clean.memberId),
          )
          .first();

        if (!existingAvatar) {
          await ctx.db.insert('humanAvatars', {
            houseId,
            memberId: clean.memberId,
            traits: sanitizeTraitsInput(args.starterTraits),
            updatedAt: now,
          });
        }
      }
    }

    if (args.claimAfterSave) {
      const existingClaimRows = await ctx.db
        .query('houseMembers')
        .withIndex('by_houseId_claimedMemberId', (q) =>
          q.eq('houseId', houseId).eq('claimedMemberId', clean.memberId),
        )
        .collect();

      const claimedByOther = existingClaimRows.some((row) => row._id !== membership._id);
      if (claimedByOther) {
        throw new ConvexError('That family member is already claimed by another account.');
      }

      await ctx.db.patch(membership._id, { claimedMemberId: clean.memberId });
    }

    return {
      id: clean.memberId,
      name: clean.name,
      relation: clean.relation,
      badgeColor: clean.badgeColor,
      kind: clean.kind,
      defaultLanguageCode: clean.defaultLanguageCode,
      voiceSpeaker: clean.voiceSpeaker,
      roomColors: clean.roomColors,
      ...(savedPhoneNumber ? { phoneNumber: savedPhoneNumber } : {}),
      ...(existing?.lastCalledAt !== undefined ? { lastCalledAt: existing.lastCalledAt } : {}),
    };
  },
});

export const deleteMember = mutation({
  args: {
    memberId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { houseId, membership } = await requireHouseMember(ctx);
    if (membership.role !== 'owner') {
      throw new ConvexError('Only the house owner can delete family members.');
    }
    const memberId = sanitizeMemberId(args.memberId);

    const existing = await ctx.db
      .query('familyMembers')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', memberId),
      )
      .first();

    if (existing) {
      await ctx.db.delete(existing._id);
    }

    const avatar = await ctx.db
      .query('humanAvatars')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', memberId),
      )
      .first();

    if (avatar) {
      await ctx.db.delete(avatar._id);
    }

    const claimRows = await ctx.db
      .query('houseMembers')
      .withIndex('by_houseId_claimedMemberId', (q) =>
        q.eq('houseId', houseId).eq('claimedMemberId', memberId),
      )
      .collect();

    for (const row of claimRows) {
      await ctx.db.patch(row._id, { claimedMemberId: undefined });
    }

    const ownLocation = await ctx.db
      .query('memberLocations')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', memberId),
      )
      .first();
    if (ownLocation) {
      await ctx.db.delete(ownLocation._id);
    }

    const allLocations = await ctx.db
      .query('memberLocations')
      .withIndex('by_houseId', (q) => q.eq('houseId', houseId))
      .collect();
    for (const loc of allLocations) {
      if (loc.roomId === memberId) {
        await ctx.db.patch(loc._id, {
          roomId: loc.memberId,
          x: DEFAULT_CHARACTER_X,
          z: DEFAULT_CHARACTER_Z,
        });
      }
    }

    const roomMemories = await ctx.db
      .query('memories')
      .withIndex('by_houseId_roomId', (q) =>
        q.eq('houseId', houseId).eq('roomId', memberId),
      )
      .collect();
    for (const memory of roomMemories) {
      await ctx.db.delete(memory._id);
      try {
        await ctx.storage.delete(memory.imageStorageId);
      } catch {
        // Ignore storage cleanup error
      }
      if (memory.voiceAudioStorageId) {
        try {
          await ctx.storage.delete(memory.voiceAudioStorageId);
        } catch {
          // Ignore storage cleanup error
        }
      }
    }

    return null;
  },
});

export const moveMyCharacter = mutation({
  args: {
    roomId: v.string(),
    x: v.number(),
    z: v.number(),
  },
  returns: memberLocationValidator,
  handler: async (ctx, args) => {
    const { houseId, membership } = await requireHouseMember(ctx);
    if (!membership.claimedMemberId) {
      throw new ConvexError('Claim your family profile before moving your character.');
    }
    const memberId = membership.claimedMemberId;

    const ownMember = await ctx.db
      .query('familyMembers')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', memberId),
      )
      .first();
    if (!ownMember) {
      throw new ConvexError('Your claimed family profile was not found in this house.');
    }

    const targetRoomId = args.roomId.trim().slice(0, 48);
    if (!targetRoomId || targetRoomId === 'pet') {
      throw new ConvexError('Invalid target room.');
    }
    if (targetRoomId !== 'living-room') {
      const targetMember = await ctx.db
        .query('familyMembers')
        .withIndex('by_houseId_memberId', (q) =>
          q.eq('houseId', houseId).eq('memberId', targetRoomId),
        )
        .first();
      if (!targetMember) {
        throw new ConvexError('That room is no longer in this house.');
      }
    }

    if (!Number.isFinite(args.x) || !Number.isFinite(args.z)) {
      throw new ConvexError('Invalid destination coordinates.');
    }

    const clamped = clampFloorCoord(args.x, args.z, targetRoomId === 'living-room');

    const existing = await ctx.db
      .query('memberLocations')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', memberId),
      )
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        roomId: targetRoomId,
        x: clamped.x,
        z: clamped.z,
      });
    } else {
      await ctx.db.insert('memberLocations', {
        houseId,
        memberId,
        roomId: targetRoomId,
        x: clamped.x,
        z: clamped.z,
      });
    }

    return {
      memberId,
      roomId: targetRoomId,
      x: clamped.x,
      z: clamped.z,
    };
  },
});

export const saveAvatar = mutation({
  args: {
    memberId: v.string(),
    traits: traitsValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { houseId, membership } = await requireHouseMember(ctx);
    const memberId = sanitizeMemberId(args.memberId);
    if (membership.role !== 'owner' && membership.claimedMemberId !== memberId) {
      throw new ConvexError('You can only edit your own avatar.');
    }

    const member = await ctx.db
      .query('familyMembers')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', memberId),
      )
      .first();

    if (!member) {
      throw new ConvexError('Family member not found in this house.');
    }

    const cleanTraits = sanitizeTraitsInput(args.traits);
    const existingAvatar = await ctx.db
      .query('humanAvatars')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', memberId),
      )
      .first();

    if (existingAvatar) {
      await ctx.db.patch(existingAvatar._id, {
        traits: cleanTraits,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert('humanAvatars', {
        houseId,
        memberId,
        traits: cleanTraits,
        updatedAt: Date.now(),
      });
    }

    return null;
  },
});

export const deleteAvatar = mutation({
  args: {
    memberId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { houseId, membership } = await requireHouseMember(ctx);
    if (membership.role !== 'owner') {
      throw new ConvexError('Only the house owner can delete avatars.');
    }
    const memberId = sanitizeMemberId(args.memberId);

    const existingAvatar = await ctx.db
      .query('humanAvatars')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', memberId),
      )
      .first();

    if (existingAvatar) {
      await ctx.db.delete(existingAvatar._id);
    }

    return null;
  },
});

export const completeTour = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const { house, membership } = await requireHouseMember(ctx);
    if (house.isDemo) {
      return null;
    }
    if (!membership.tourCompletedAt) {
      await ctx.db.patch(membership._id, {
        tourCompletedAt: Date.now(),
      });
    }
    return null;
  },
});

export const markMemberCalled = mutation({
  args: {
    memberId: v.string(),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    const { houseId } = await requireHouseMember(ctx);
    const memberId = sanitizeMemberId(args.memberId);

    const targetMember = await ctx.db
      .query('familyMembers')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', memberId),
      )
      .first();

    if (!targetMember) {
      throw new ConvexError('Family member not found in this house.');
    }

    const now = Date.now();
    await ctx.db.patch(targetMember._id, {
      lastCalledAt: now,
      updatedAt: now,
    });

    return now;
  },
});
