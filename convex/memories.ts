import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { DEMO_MAX_MEMORIES_PER_HOUSE, DEMO_MAX_MESSAGE_CHARS } from './demoLimits';
import { getHouseMemberOrNull, requireHouseMember } from './houseAuth';

const LIVING_ROOM_ID = 'living-room';
const MAX_TITLE_LENGTH = 48;
const MAX_TRANSCRIPT_LENGTH = 1000;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const MAX_SHELF_SLOTS = 9;
const MAX_LIST_MEMORIES = 100;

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
  'unknown',
]);

const FRAME_SLOT_COORDS: Record<string, { x: number; y: number; z: number }> = {
  frame_left: { x: -2.36, y: 2.52, z: -3.1 },
  frame_right: { x: -1.62, y: 2.52, z: -3.1 },
};

const SHELF_ORIGIN_X = 0.78;
const SHELF_ORIGIN_Y = 0.04;
const SHELF_ORIGIN_Z = -2.84;
const SLOT_LOCAL_Z = 0.04;
const COLUMN_OFFSETS_X = [-0.54, 0, 0.54] as const;
const TIER_TOP_YS = [0.56, 1.16, 1.76] as const;

const SHELF_SLOT_COORDS: Record<string, { x: number; y: number; z: number }> = {};
for (let row = 0; row < TIER_TOP_YS.length; row++) {
  for (let col = 0; col < COLUMN_OFFSETS_X.length; col++) {
    SHELF_SLOT_COORDS[`shelf_${row}_${col}`] = {
      x: SHELF_ORIGIN_X + COLUMN_OFFSETS_X[col],
      y: SHELF_ORIGIN_Y + TIER_TOP_YS[row],
      z: SHELF_ORIGIN_Z + SLOT_LOCAL_Z,
    };
  }
}

const memoryItemValidator = v.object({
  id: v.id('memories'),
  kind: v.union(v.literal('frame'), v.literal('shelf')),
  roomId: v.string(),
  slotId: v.string(),
  x: v.number(),
  y: v.number(),
  z: v.number(),
  title: v.string(),
  imageUrl: v.union(v.null(), v.string()),
  creatorName: v.string(),
  voiceAudioUrl: v.union(v.null(), v.string()),
  voiceTranscript: v.union(v.null(), v.string()),
  voiceLanguageCode: v.union(v.null(), v.string()),
  voiceRecordedByName: v.union(v.null(), v.string()),
  voiceRecordedAtIso: v.union(v.null(), v.string()),
  canDelete: v.boolean(),
  canEditVoice: v.boolean(),
  createdAtIso: v.string(),
});

export const listMemories = query({
  args: {},
  returns: v.union(v.null(), v.array(memoryItemValidator)),
  handler: async (ctx) => {
    const houseCtx = await getHouseMemberOrNull(ctx);
    if (!houseCtx) {
      return null;
    }
    const { houseId, userId, membership } = houseCtx;

    const docs = await ctx.db
      .query('memories')
      .withIndex('by_houseId_createdAt', (q) => q.eq('houseId', houseId))
      .order('desc')
      .take(MAX_LIST_MEMORIES);

    return await Promise.all(
      docs.map(async (doc) => {
        const imageUrl = await ctx.storage.getUrl(doc.imageStorageId);
        const voiceAudioUrl = doc.voiceAudioStorageId
          ? await ctx.storage.getUrl(doc.voiceAudioStorageId)
          : null;

        const isCreator =
          doc.createdByUserId === userId ||
          (Boolean(membership.claimedMemberId) &&
            doc.createdByMemberId === membership.claimedMemberId);
        const isRoomOwner =
          doc.kind === 'shelf' &&
          Boolean(membership.claimedMemberId) &&
          doc.roomId === membership.claimedMemberId;
        const isVoiceRecorder =
          doc.voiceRecordedByUserId === userId ||
          (Boolean(membership.claimedMemberId) &&
            doc.voiceRecordedByMemberId === membership.claimedMemberId);

        const canDelete = membership.role === 'owner' || isCreator || isRoomOwner;
        const hasVoice = Boolean(doc.voiceAudioStorageId || doc.voiceTranscript);
        const canEditVoice = !hasVoice || canDelete || isVoiceRecorder;

        return {
          id: doc._id,
          kind: doc.kind,
          roomId: doc.roomId,
          slotId: doc.slotId,
          x: doc.x,
          y: doc.y,
          z: doc.z,
          title: doc.title,
          imageUrl,
          creatorName: doc.creatorName,
          voiceAudioUrl,
          voiceTranscript: doc.voiceTranscript ?? null,
          voiceLanguageCode: doc.voiceLanguageCode ?? null,
          voiceRecordedByName: doc.voiceRecordedByName ?? null,
          voiceRecordedAtIso: doc.voiceRecordedAt
            ? new Date(doc.voiceRecordedAt).toISOString()
            : null,
          canDelete,
          canEditVoice,
          createdAtIso: new Date(doc.createdAt).toISOString(),
        };
      }),
    );
  },
});

export const saveMemory = mutation({
  args: {
    kind: v.union(v.literal('frame'), v.literal('shelf')),
    roomId: v.string(),
    slotId: v.string(),
    title: v.string(),
    imageStorageId: v.id('_storage'),
  },
  returns: v.id('memories'),
  handler: async (ctx, args) => {
    const { userId, houseId, house, membership } = await requireHouseMember(ctx);

    const cleanupUpload = async () => {
      try {
        await ctx.storage.delete(args.imageStorageId);
      } catch {
        // Ignore cleanup failure
      }
    };

    const roomId = args.roomId.trim().slice(0, 48);
    const slotId = args.slotId.trim().slice(0, 32);
    const title = args.title.trim().slice(0, MAX_TITLE_LENGTH) || (args.kind === 'frame' ? 'Photo frame' : 'Shelf memory');

    const fileMeta = await ctx.db.system.get('_storage', args.imageStorageId);
    if (!fileMeta) {
      throw new ConvexError('Uploaded photo was not found.');
    }
    const contentType = (fileMeta.contentType ?? '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('image/') || contentType.includes('svg')) {
      await cleanupUpload();
      throw new ConvexError('Only raster photo uploads (PNG, JPEG, WebP) are allowed.');
    }
    if (fileMeta.size <= 0 || fileMeta.size > MAX_IMAGE_BYTES) {
      await cleanupUpload();
      throw new ConvexError('Uploaded photo exceeds the 2 MB limit.');
    }

    let creatorName = 'Family Member';
    const creatorMemberId = membership.claimedMemberId;
    if (creatorMemberId) {
      const member = await ctx.db
        .query('familyMembers')
        .withIndex('by_houseId_memberId', (q) =>
          q.eq('houseId', houseId).eq('memberId', creatorMemberId),
        )
        .first();
      if (member?.name.trim()) {
        creatorName = member.name.trim();
      }
    }

    const now = Date.now();

    if (args.kind === 'frame') {
      if (roomId !== LIVING_ROOM_ID) {
        await cleanupUpload();
        throw new ConvexError('Wall photo frames are in the Living Room.');
      }
      const coords = FRAME_SLOT_COORDS[slotId];
      if (!coords) {
        await cleanupUpload();
        throw new ConvexError('Choose Left Frame or Right Frame.');
      }

      const existing = await ctx.db
        .query('memories')
        .withIndex('by_houseId_roomId_slotId', (q) =>
          q.eq('houseId', houseId).eq('roomId', roomId).eq('slotId', slotId),
        )
        .first();

      if (existing) {
        const isExistingCreator =
          existing.createdByUserId === userId ||
          (Boolean(creatorMemberId) && existing.createdByMemberId === creatorMemberId);
        if (membership.role !== 'owner' && !isExistingCreator) {
          await cleanupUpload();
          throw new ConvexError(
            'Only the frame creator or house owner can replace this frame.',
          );
        }

        const oldImageId = existing.imageStorageId;
        const oldVoiceId = existing.voiceAudioStorageId;
        await ctx.db.delete(existing._id);
        const nextId = await ctx.db.insert('memories', {
          houseId,
          kind: 'frame',
          roomId,
          slotId,
          x: coords.x,
          y: coords.y,
          z: coords.z,
          title,
          imageStorageId: args.imageStorageId,
          createdByUserId: userId,
          ...(creatorMemberId ? { createdByMemberId: creatorMemberId } : {}),
          creatorName,
          createdAt: now,
          updatedAt: now,
        });

        try {
          await ctx.storage.delete(oldImageId);
        } catch {
          // Ignore old file deletion error
        }
        if (oldVoiceId) {
          try {
            await ctx.storage.delete(oldVoiceId);
          } catch {
            // Ignore old audio deletion error
          }
        }
        return nextId;
      }

      if (house.isDemo) {
        const existingCount = await ctx.db
          .query('memories')
          .withIndex('by_houseId_createdAt', (q) => q.eq('houseId', houseId))
          .collect();
        if (existingCount.length >= DEMO_MAX_MEMORIES_PER_HOUSE) {
          await cleanupUpload();
          throw new ConvexError(
            `Demo houses can keep up to ${DEMO_MAX_MEMORIES_PER_HOUSE} memories.`,
          );
        }
      }

      return await ctx.db.insert('memories', {
        houseId,
        kind: 'frame',
        roomId,
        slotId,
        x: coords.x,
        y: coords.y,
        z: coords.z,
        title,
        imageStorageId: args.imageStorageId,
        createdByUserId: userId,
        ...(creatorMemberId ? { createdByMemberId: creatorMemberId } : {}),
        creatorName,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Shelf cutout placement in a personal family member room
    if (!roomId || roomId === LIVING_ROOM_ID) {
      await cleanupUpload();
      throw new ConvexError('Shelf memories can only be placed in personal rooms.');
    }
    const coords = SHELF_SLOT_COORDS[slotId];
    if (!coords) {
      await cleanupUpload();
      throw new ConvexError('Choose an empty shelf slot.');
    }

    const roomMember = await ctx.db
      .query('familyMembers')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', roomId),
      )
      .first();
    if (!roomMember || roomMember.kind !== 'human') {
      await cleanupUpload();
      throw new ConvexError('Personal room not found in this house.');
    }

    const roomMemories = await ctx.db
      .query('memories')
      .withIndex('by_houseId_roomId', (q) =>
        q.eq('houseId', houseId).eq('roomId', roomId),
      )
      .collect();
    const roomShelfMemories = roomMemories.filter((m) => m.kind === 'shelf');

    if (roomShelfMemories.length >= MAX_SHELF_SLOTS) {
      await cleanupUpload();
      throw new ConvexError('This shelf is full (9/9). Delete an item from the shelf first.');
    }
    if (roomShelfMemories.some((m) => m.slotId === slotId)) {
      await cleanupUpload();
      throw new ConvexError('That shelf slot already has a memory.');
    }

    if (house.isDemo) {
      const existingCount = await ctx.db
        .query('memories')
        .withIndex('by_houseId_createdAt', (q) => q.eq('houseId', houseId))
        .collect();
      if (existingCount.length >= DEMO_MAX_MEMORIES_PER_HOUSE) {
        await cleanupUpload();
        throw new ConvexError(
          `Demo houses can keep up to ${DEMO_MAX_MEMORIES_PER_HOUSE} memories.`,
        );
      }
    }

    return await ctx.db.insert('memories', {
      houseId,
      kind: 'shelf',
      roomId,
      slotId,
      x: coords.x,
      y: coords.y,
      z: coords.z,
      title,
      imageStorageId: args.imageStorageId,
      createdByUserId: userId,
      ...(creatorMemberId ? { createdByMemberId: creatorMemberId } : {}),
      creatorName,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const setMemoryVoiceNote = mutation({
  args: {
    memoryId: v.id('memories'),
    audioStorageId: v.id('_storage'),
    transcript: v.string(),
    languageCode: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { userId, houseId, house, membership } = await requireHouseMember(ctx);

    const cleanupAudio = async () => {
      try {
        await ctx.storage.delete(args.audioStorageId);
      } catch {
        // Ignore cleanup failure
      }
    };

    const memory = await ctx.db.get(args.memoryId);
    if (!memory || memory.houseId !== houseId) {
      await cleanupAudio();
      throw new ConvexError('Memory not found in this house.');
    }

    const isCreator =
      memory.createdByUserId === userId ||
      (Boolean(membership.claimedMemberId) &&
        memory.createdByMemberId === membership.claimedMemberId);
    const isRoomOwner =
      memory.kind === 'shelf' &&
      Boolean(membership.claimedMemberId) &&
      memory.roomId === membership.claimedMemberId;
    const isVoiceRecorder =
      memory.voiceRecordedByUserId === userId ||
      (Boolean(membership.claimedMemberId) &&
        memory.voiceRecordedByMemberId === membership.claimedMemberId);
    const hasVoice = Boolean(memory.voiceAudioStorageId || memory.voiceTranscript);

    if (hasVoice && membership.role !== 'owner' && !isCreator && !isRoomOwner && !isVoiceRecorder) {
      await cleanupAudio();
      throw new ConvexError('Only the memory creator, voice author, or house owner can replace this note.');
    }

    const maxTranscript = house.isDemo ? DEMO_MAX_MESSAGE_CHARS : MAX_TRANSCRIPT_LENGTH;
    const transcript = args.transcript.trim();
    const languageCode = args.languageCode.trim() || 'unknown';

    if (!transcript || transcript.length > maxTranscript) {
      await cleanupAudio();
      throw new ConvexError(`Voice note transcript must be 1 to ${maxTranscript} characters.`);
    }
    if (!ALLOWED_LANGUAGE_CODES.has(languageCode)) {
      await cleanupAudio();
      throw new ConvexError('Unsupported language code.');
    }

    const fileMeta = await ctx.db.system.get('_storage', args.audioStorageId);
    if (!fileMeta) {
      throw new ConvexError('Uploaded voice clip was not found.');
    }
    const contentType = (fileMeta.contentType ?? '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('audio/') && contentType !== 'video/webm') {
      await cleanupAudio();
      throw new ConvexError('Only audio recordings are allowed.');
    }
    if (fileMeta.size <= 0 || fileMeta.size > MAX_AUDIO_BYTES) {
      await cleanupAudio();
      throw new ConvexError('Voice clip exceeds the 5 MB upload limit.');
    }

    let recordedByName = 'Family Member';
    const recorderMemberId = membership.claimedMemberId;
    if (recorderMemberId) {
      const member = await ctx.db
        .query('familyMembers')
        .withIndex('by_houseId_memberId', (q) =>
          q.eq('houseId', houseId).eq('memberId', recorderMemberId),
        )
        .first();
      if (member?.name.trim()) {
        recordedByName = member.name.trim();
      }
    }

    const previousAudioId = memory.voiceAudioStorageId;
    const now = Date.now();
    await ctx.db.patch(memory._id, {
      voiceAudioStorageId: args.audioStorageId,
      voiceTranscript: transcript,
      voiceLanguageCode: languageCode,
      voiceRecordedByUserId: userId,
      ...(recorderMemberId ? { voiceRecordedByMemberId: recorderMemberId } : {}),
      voiceRecordedByName: recordedByName,
      voiceRecordedAt: now,
      updatedAt: now,
    });

    if (previousAudioId && previousAudioId !== args.audioStorageId) {
      try {
        await ctx.storage.delete(previousAudioId);
      } catch {
        // Ignore old audio cleanup error
      }
    }

    return null;
  },
});

export const deleteMemory = mutation({
  args: {
    memoryId: v.id('memories'),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { userId, houseId, membership } = await requireHouseMember(ctx);
    const memory = await ctx.db.get(args.memoryId);
    if (!memory || memory.houseId !== houseId) {
      throw new ConvexError('Memory not found in this house.');
    }

    const isCreator =
      memory.createdByUserId === userId ||
      (Boolean(membership.claimedMemberId) &&
        memory.createdByMemberId === membership.claimedMemberId);
    const isRoomOwner =
      memory.kind === 'shelf' &&
      Boolean(membership.claimedMemberId) &&
      memory.roomId === membership.claimedMemberId;

    if (membership.role !== 'owner' && !isCreator && !isRoomOwner) {
      throw new ConvexError('Only the creator, room owner, or house owner can delete this memory.');
    }

    await ctx.db.delete(memory._id);

    try {
      await ctx.storage.delete(memory.imageStorageId);
    } catch {
      // Ignore missing storage blob
    }
    if (memory.voiceAudioStorageId) {
      try {
        await ctx.storage.delete(memory.voiceAudioStorageId);
      } catch {
        // Ignore missing storage blob
      }
    }

    return null;
  },
});
