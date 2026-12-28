import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { DEMO_MAX_MESSAGE_CHARS } from './demoLimits';
import { getHouseMemberOrNull, requireHouseMember } from './houseAuth';

const FAMILY_GROUP_ID = 'family-group';
const MAX_TEXT_LENGTH = 1000;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB max per synthesized voice clip
const MAX_LIST_MESSAGES = 100;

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

const MAX_GIFT_NOTE_LENGTH = 120;

const giftTypeValidator = v.union(
  v.literal('flower'),
  v.literal('sweets'),
  v.literal('diya'),
  v.literal('heart'),
);

const GIFT_SENT_LABELS = {
  flower: 'Sent a flower',
  sweets: 'Sent sweets',
  diya: 'Sent a diya',
  heart: 'Sent a heart',
} as const;

const chatMessageReturnValidator = v.object({
  id: v.id('chatMessages'),
  threadId: v.string(),
  senderMemberId: v.union(v.null(), v.string()),
  senderName: v.string(),
  isOwnMessage: v.boolean(),
  recipientLabel: v.string(),
  originalText: v.string(),
  translatedText: v.string(),
  targetLanguageCode: v.string(),
  giftType: v.optional(giftTypeValidator),
  isReminder: v.optional(v.boolean()),
  audioUrl: v.union(v.null(), v.string()),
  createdAtIso: v.string(),
});

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireHouseMember(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const listMessages = query({
  args: {},
  returns: v.union(v.null(), v.array(chatMessageReturnValidator)),
  handler: async (ctx) => {
    const houseCtx = await getHouseMemberOrNull(ctx);
    if (!houseCtx) {
      return null;
    }
    const { houseId, userId, membership } = houseCtx;

    const recentDocs = await ctx.db
      .query('chatMessages')
      .withIndex('by_houseId_createdAt', (q) => q.eq('houseId', houseId))
      .order('desc')
      .take(MAX_LIST_MESSAGES);

    recentDocs.reverse();

    const visibleDocs = recentDocs.filter((doc) => {
      if (!doc.isReminder || doc.threadId === FAMILY_GROUP_ID) {
        return true;
      }
      const isCreator =
        doc.senderUserId === userId ||
        (Boolean(membership.claimedMemberId) &&
          doc.senderMemberId === membership.claimedMemberId);
      const isRecipient =
        Boolean(membership.claimedMemberId) && doc.threadId === membership.claimedMemberId;
      return isCreator || isRecipient;
    });

    const results = await Promise.all(
      visibleDocs.map(async (doc) => {
        const audioUrl = doc.audioStorageId
          ? await ctx.storage.getUrl(doc.audioStorageId)
          : null;
        const isOwnMessage = membership.claimedMemberId
          ? doc.senderMemberId === membership.claimedMemberId ||
            (!doc.senderMemberId && doc.senderUserId === userId)
          : doc.senderUserId === userId;

        return {
          id: doc._id,
          threadId: doc.threadId,
          senderMemberId: doc.senderMemberId ?? null,
          senderName: doc.senderName,
          isOwnMessage,
          recipientLabel: doc.recipientLabel,
          originalText: doc.originalText,
          translatedText: doc.translatedText,
          targetLanguageCode: doc.targetLanguageCode,
          ...(doc.giftType ? { giftType: doc.giftType } : {}),
          ...(doc.isReminder ? { isReminder: true } : {}),
          audioUrl,
          createdAtIso: new Date(doc.createdAt).toISOString(),
        };
      }),
    );

    return results;
  },
});

export const sendMessage = mutation({
  args: {
    threadId: v.string(),
    recipientLabel: v.string(),
    originalText: v.string(),
    translatedText: v.string(),
    targetLanguageCode: v.string(),
    speaker: v.union(v.literal('priya'), v.literal('shubh')),
    audioStorageId: v.id('_storage'),
  },
  returns: v.id('chatMessages'),
  handler: async (ctx, args) => {
    const { userId, houseId, house, membership } = await requireHouseMember(ctx);
    const maxTextLength = house.isDemo ? DEMO_MAX_MESSAGE_CHARS : MAX_TEXT_LENGTH;

    const threadId = args.threadId.trim().slice(0, 64);
    const originalText = args.originalText.trim();
    const translatedText = args.translatedText.trim();
    const targetLanguageCode = args.targetLanguageCode.trim();

    if (!threadId) {
      await ctx.storage.delete(args.audioStorageId);
      throw new ConvexError('Invalid chat thread.');
    }
    if (!originalText || originalText.length > maxTextLength) {
      await ctx.storage.delete(args.audioStorageId);
      throw new ConvexError(`Message must be 1 to ${maxTextLength} characters.`);
    }
    if (!translatedText || translatedText.length > maxTextLength * 2) {
      await ctx.storage.delete(args.audioStorageId);
      throw new ConvexError('Translated message is invalid.');
    }
    if (!ALLOWED_LANGUAGE_CODES.has(targetLanguageCode)) {
      await ctx.storage.delete(args.audioStorageId);
      throw new ConvexError('Unsupported language code.');
    }

    const fileMeta = await ctx.db.system.get('_storage', args.audioStorageId);
    if (!fileMeta) {
      throw new ConvexError('Uploaded audio file was not found.');
    }

    const contentType = (fileMeta.contentType ?? '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('audio/')) {
      await ctx.storage.delete(args.audioStorageId);
      throw new ConvexError('Only audio file uploads are allowed.');
    }
    if (fileMeta.size <= 0 || fileMeta.size > MAX_AUDIO_BYTES) {
      await ctx.storage.delete(args.audioStorageId);
      throw new ConvexError('Audio clip exceeds the 5 MB upload limit.');
    }

    let recipientLabel = args.recipientLabel.trim().slice(0, 48) || 'Family Group';
    if (threadId !== FAMILY_GROUP_ID) {
      const targetMember = await ctx.db
        .query('familyMembers')
        .withIndex('by_houseId_memberId', (q) =>
          q.eq('houseId', houseId).eq('memberId', threadId),
        )
        .first();
      if (!targetMember) {
        await ctx.storage.delete(args.audioStorageId);
        throw new ConvexError('Recipient member not found in this house.');
      }
      recipientLabel = targetMember.name;
    } else {
      recipientLabel = 'Family Group';
    }

    let senderName = 'Family Member';
    const senderMemberId = membership.claimedMemberId;
    if (senderMemberId) {
      const senderMember = await ctx.db
        .query('familyMembers')
        .withIndex('by_houseId_memberId', (q) =>
          q.eq('houseId', houseId).eq('memberId', senderMemberId),
        )
        .first();
      if (senderMember?.name.trim()) {
        senderName = senderMember.name.trim();
      }
    }

    return await ctx.db.insert('chatMessages', {
      houseId,
      threadId,
      senderUserId: userId,
      ...(senderMemberId ? { senderMemberId } : {}),
      senderName,
      recipientLabel,
      originalText,
      translatedText,
      targetLanguageCode,
      speaker: args.speaker,
      audioStorageId: args.audioStorageId,
      createdAt: Date.now(),
    });
  },
});

export const sendGift = mutation({
  args: {
    memberId: v.string(),
    giftType: giftTypeValidator,
    note: v.optional(v.string()),
  },
  returns: v.id('chatMessages'),
  handler: async (ctx, args) => {
    const { userId, houseId, house, membership } = await requireHouseMember(ctx);
    const memberId = args.memberId.trim().slice(0, 64);
    if (!memberId) {
      throw new ConvexError('Invalid recipient member.');
    }

    const noteLimit = house.isDemo
      ? Math.min(MAX_GIFT_NOTE_LENGTH, DEMO_MAX_MESSAGE_CHARS)
      : MAX_GIFT_NOTE_LENGTH;
    const trimmedNote = (args.note ?? '').trim();
    if (trimmedNote.length > noteLimit) {
      throw new ConvexError(`Gift note must be ${noteLimit} characters or less.`);
    }

    const targetMember = await ctx.db
      .query('familyMembers')
      .withIndex('by_houseId_memberId', (q) =>
        q.eq('houseId', houseId).eq('memberId', memberId),
      )
      .first();
    if (!targetMember) {
      throw new ConvexError('Recipient member not found in this house.');
    }

    let senderName = 'Family Member';
    const senderMemberId = membership.claimedMemberId;
    if (senderMemberId) {
      const senderMember = await ctx.db
        .query('familyMembers')
        .withIndex('by_houseId_memberId', (q) =>
          q.eq('houseId', houseId).eq('memberId', senderMemberId),
        )
        .first();
      if (senderMember?.name.trim()) {
        senderName = senderMember.name.trim();
      }
    }

    const fallbackText = GIFT_SENT_LABELS[args.giftType];
    const messageText = trimmedNote || fallbackText;

    return await ctx.db.insert('chatMessages', {
      houseId,
      threadId: memberId,
      senderUserId: userId,
      ...(senderMemberId ? { senderMemberId } : {}),
      senderName,
      recipientLabel: targetMember.name,
      originalText: messageText,
      translatedText: messageText,
      targetLanguageCode: targetMember.defaultLanguageCode,
      speaker: targetMember.voiceSpeaker,
      giftType: args.giftType,
      createdAt: Date.now(),
    });
  },
});
