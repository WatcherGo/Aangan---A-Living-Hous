import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation, mutation, query } from './_generated/server';
import { DEMO_MAX_MESSAGE_CHARS } from './demoLimits';
import { getHouseMemberOrNull, requireHouseMember } from './houseAuth';

const FAMILY_GROUP_ID = 'family-group';
const MAX_TEXT_LENGTH = 1000;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const DEMO_MAX_ACTIVE_REMINDERS = 5;
const MAX_SCHEDULE_HORIZON_MS = 366 * 24 * 60 * 60 * 1000;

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

const reminderListItemValidator = v.object({
  id: v.id('reminders'),
  threadId: v.string(),
  recipientLabel: v.string(),
  creatorName: v.string(),
  originalText: v.string(),
  translatedText: v.string(),
  targetLanguageCode: v.string(),
  remindAt: v.number(),
  canCancel: v.boolean(),
});

export const listReminders = query({
  args: {},
  returns: v.union(v.null(), v.array(reminderListItemValidator)),
  handler: async (ctx) => {
    const houseCtx = await getHouseMemberOrNull(ctx);
    if (!houseCtx) {
      return null;
    }
    const { houseId, userId, membership } = houseCtx;

    const scheduledDocs = await ctx.db
      .query('reminders')
      .withIndex('by_houseId_status_remindAt', (q) =>
        q.eq('houseId', houseId).eq('status', 'scheduled'),
      )
      .order('asc')
      .take(50);

    const visibleDocs = scheduledDocs.filter((doc) => {
      const isCreator =
        doc.createdByUserId === userId ||
        (Boolean(membership.claimedMemberId) &&
          doc.createdByMemberId === membership.claimedMemberId);
      if (doc.threadId === FAMILY_GROUP_ID) {
        return true;
      }
      const isRecipient =
        Boolean(membership.claimedMemberId) && doc.threadId === membership.claimedMemberId;
      return isCreator || isRecipient;
    });

    return visibleDocs.map((doc) => {
      const isCreator =
        doc.createdByUserId === userId ||
        (Boolean(membership.claimedMemberId) &&
          doc.createdByMemberId === membership.claimedMemberId);
      return {
        id: doc._id,
        threadId: doc.threadId,
        recipientLabel: doc.recipientLabel,
        creatorName: doc.creatorName,
        originalText: doc.originalText,
        translatedText: doc.translatedText,
        targetLanguageCode: doc.targetLanguageCode,
        remindAt: doc.remindAt,
        canCancel: isCreator || membership.role === 'owner',
      };
    });
  },
});

export const createReminder = mutation({
  args: {
    threadId: v.string(),
    recipientLabel: v.string(),
    originalText: v.string(),
    translatedText: v.string(),
    targetLanguageCode: v.string(),
    speaker: v.union(v.literal('priya'), v.literal('shubh')),
    remindAt: v.number(),
    audioStorageId: v.optional(v.id('_storage')),
  },
  returns: v.id('reminders'),
  handler: async (ctx, args) => {
    const { userId, houseId, house, membership } = await requireHouseMember(ctx);
    const maxTextLength = house.isDemo ? DEMO_MAX_MESSAGE_CHARS : MAX_TEXT_LENGTH;

    const cleanupAudio = async () => {
      if (args.audioStorageId) {
        try {
          await ctx.storage.delete(args.audioStorageId);
        } catch {
          // Ignore storage cleanup error
        }
      }
    };

    const threadId = args.threadId.trim().slice(0, 64);
    const originalText = args.originalText.trim();
    const translatedText = args.translatedText.trim();
    const targetLanguageCode = args.targetLanguageCode.trim();
    const now = Date.now();
    const remindAt = Math.round(args.remindAt);

    if (!threadId) {
      await cleanupAudio();
      throw new ConvexError('Invalid reminder recipient.');
    }
    if (!originalText || originalText.length > maxTextLength) {
      await cleanupAudio();
      throw new ConvexError(`Reminder must be 1 to ${maxTextLength} characters.`);
    }
    if (!translatedText || translatedText.length > maxTextLength * 2) {
      await cleanupAudio();
      throw new ConvexError('Translated reminder text is invalid.');
    }
    if (!ALLOWED_LANGUAGE_CODES.has(targetLanguageCode)) {
      await cleanupAudio();
      throw new ConvexError('Unsupported language code.');
    }
    if (!Number.isFinite(args.remindAt) || remindAt <= now || remindAt > now + MAX_SCHEDULE_HORIZON_MS) {
      await cleanupAudio();
      throw new ConvexError('Choose a valid future date and time.');
    }

    if (args.audioStorageId) {
      const fileMeta = await ctx.db.system.get('_storage', args.audioStorageId);
      if (!fileMeta) {
        throw new ConvexError('Uploaded reminder audio was not found.');
      }
      const contentType = (fileMeta.contentType ?? '').split(';')[0].trim().toLowerCase();
      if (!contentType.startsWith('audio/')) {
        await cleanupAudio();
        throw new ConvexError('Only audio file uploads are allowed.');
      }
      if (fileMeta.size <= 0 || fileMeta.size > MAX_AUDIO_BYTES) {
        await cleanupAudio();
        throw new ConvexError('Reminder audio clip exceeds the 5 MB upload limit.');
      }
    }

    if (house.isDemo) {
      const activeScheduled = await ctx.db
        .query('reminders')
        .withIndex('by_houseId_status_remindAt', (q) =>
          q.eq('houseId', houseId).eq('status', 'scheduled'),
        )
        .collect();
      if (activeScheduled.length >= DEMO_MAX_ACTIVE_REMINDERS) {
        await cleanupAudio();
        throw new ConvexError(
          `Demo houses can have at most ${DEMO_MAX_ACTIVE_REMINDERS} active reminders.`,
        );
      }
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
        await cleanupAudio();
        throw new ConvexError('Recipient member not found in this house.');
      }
      recipientLabel = targetMember.name;
    } else {
      recipientLabel = 'Family Group';
    }

    let creatorName = 'Family Member';
    const creatorMemberId = membership.claimedMemberId;
    if (creatorMemberId) {
      const creatorMember = await ctx.db
        .query('familyMembers')
        .withIndex('by_houseId_memberId', (q) =>
          q.eq('houseId', houseId).eq('memberId', creatorMemberId),
        )
        .first();
      if (creatorMember?.name.trim()) {
        creatorName = creatorMember.name.trim();
      }
    }

    const reminderId = await ctx.db.insert('reminders', {
      houseId,
      createdByUserId: userId,
      ...(creatorMemberId ? { createdByMemberId: creatorMemberId } : {}),
      creatorName,
      threadId,
      recipientLabel,
      originalText,
      translatedText,
      targetLanguageCode,
      speaker: args.speaker,
      ...(args.audioStorageId ? { audioStorageId: args.audioStorageId } : {}),
      remindAt,
      status: 'scheduled',
      createdAt: now,
    });

    const scheduledFunctionId = await ctx.scheduler.runAt(
      remindAt,
      internal.reminders.fireReminder,
      { reminderId },
    );

    await ctx.db.patch(reminderId, { scheduledFunctionId });

    return reminderId;
  },
});

export const cancelReminder = mutation({
  args: {
    reminderId: v.id('reminders'),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { userId, houseId, membership } = await requireHouseMember(ctx);
    const reminder = await ctx.db.get(args.reminderId);
    if (!reminder || reminder.houseId !== houseId) {
      throw new ConvexError('Reminder not found.');
    }

    const isCreator =
      reminder.createdByUserId === userId ||
      (Boolean(membership.claimedMemberId) &&
        reminder.createdByMemberId === membership.claimedMemberId);
    if (!isCreator && membership.role !== 'owner') {
      throw new ConvexError('Only the reminder creator or house owner can cancel.');
    }

    if (reminder.status === 'cancelled') {
      return null;
    }
    if (reminder.status === 'sent') {
      throw new ConvexError('This reminder has already been delivered to chat.');
    }

    if (reminder.scheduledFunctionId) {
      try {
        await ctx.scheduler.cancel(reminder.scheduledFunctionId);
      } catch {
        // Ignore if scheduled job already completed or expired
      }
    }

    if (reminder.audioStorageId) {
      try {
        await ctx.storage.delete(reminder.audioStorageId);
      } catch {
        // Ignore missing storage blob
      }
    }

    await ctx.db.patch(reminder._id, { status: 'cancelled' });
    return null;
  },
});

export const fireReminder = internalMutation({
  args: {
    reminderId: v.id('reminders'),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const reminder = await ctx.db.get(args.reminderId);
    if (!reminder || reminder.status !== 'scheduled') {
      return null;
    }

    const house = await ctx.db.get(reminder.houseId);
    if (!house) {
      if (reminder.audioStorageId) {
        try {
          await ctx.storage.delete(reminder.audioStorageId);
        } catch {
          // Ignore cleanup errors
        }
      }
      await ctx.db.patch(reminder._id, { status: 'cancelled' });
      return null;
    }

    let targetThreadId = reminder.threadId;
    let targetLabel = reminder.recipientLabel;
    if (targetThreadId !== FAMILY_GROUP_ID) {
      const targetMember = await ctx.db
        .query('familyMembers')
        .withIndex('by_houseId_memberId', (q) =>
          q.eq('houseId', reminder.houseId).eq('memberId', targetThreadId),
        )
        .first();
      if (!targetMember) {
        if (reminder.audioStorageId) {
          try {
            await ctx.storage.delete(reminder.audioStorageId);
          } catch {
            // Ignore cleanup errors
          }
        }
        await ctx.db.patch(reminder._id, { status: 'cancelled' });
        return null;
      }
      targetLabel = targetMember.name;
    }

    await ctx.db.insert('chatMessages', {
      houseId: reminder.houseId,
      threadId: targetThreadId,
      senderUserId: reminder.createdByUserId,
      ...(reminder.createdByMemberId ? { senderMemberId: reminder.createdByMemberId } : {}),
      senderName: reminder.creatorName,
      recipientLabel: targetLabel,
      originalText: reminder.originalText,
      translatedText: reminder.translatedText,
      targetLanguageCode: reminder.targetLanguageCode,
      speaker: reminder.speaker,
      ...(reminder.audioStorageId ? { audioStorageId: reminder.audioStorageId } : {}),
      isReminder: true,
      createdAt: Date.now(),
    });

    await ctx.db.patch(reminder._id, { status: 'sent' });
    return null;
  },
});
