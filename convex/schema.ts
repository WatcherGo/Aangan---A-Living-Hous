import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

const roomColorsValidator = v.object({
  wall: v.string(),
  wallCap: v.string(),
  rugBorder: v.string(),
  rugCenter: v.string(),
  rugSolid: v.string(),
  rugCheckerAlt: v.string(),
});

const humanTraitsValidator = v.object({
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

export default defineSchema({
  users: defineTable({
    username: v.string(),
    createdAt: v.number(),
    isDemo: v.optional(v.boolean()),
  }),
  houses: defineTable({
    name: v.string(),
    inviteCode: v.string(),
    createdBy: v.id('users'),
    createdAt: v.number(),
    petsInitialized: v.optional(v.boolean()),
    isDemo: v.optional(v.boolean()),
    demoSarvamCalls: v.optional(v.number()),
  }).index('by_inviteCode', ['inviteCode']),
  demoDailyLimits: defineTable({
    dayKey: v.string(),
    housesCreated: v.number(),
    sarvamCalls: v.number(),
  }).index('by_dayKey', ['dayKey']),
  houseMembers: defineTable({
    houseId: v.id('houses'),
    userId: v.id('users'),
    role: v.union(v.literal('owner'), v.literal('member')),
    claimedMemberId: v.optional(v.string()),
    joinedAt: v.number(),
    tourCompletedAt: v.optional(v.number()),
  })
    .index('by_userId', ['userId'])
    .index('by_houseId', ['houseId'])
    .index('by_houseId_userId', ['houseId', 'userId'])
    .index('by_houseId_claimedMemberId', ['houseId', 'claimedMemberId']),
  familyMembers: defineTable({
    houseId: v.id('houses'),
    memberId: v.string(),
    name: v.string(),
    relation: v.string(),
    badgeColor: v.string(),
    kind: v.union(v.literal('human'), v.literal('pet')),
    defaultLanguageCode: v.string(),
    voiceSpeaker: v.union(v.literal('priya'), v.literal('shubh')),
    roomColors: v.optional(roomColorsValidator),
    phoneNumber: v.optional(v.string()),
    lastCalledAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index('by_houseId', ['houseId'])
    .index('by_houseId_memberId', ['houseId', 'memberId']),
  humanAvatars: defineTable({
    houseId: v.id('houses'),
    memberId: v.string(),
    traits: humanTraitsValidator,
    updatedAt: v.number(),
  })
    .index('by_houseId', ['houseId'])
    .index('by_houseId_memberId', ['houseId', 'memberId']),
  chatMessages: defineTable({
    houseId: v.id('houses'),
    threadId: v.string(),
    senderUserId: v.id('users'),
    senderMemberId: v.optional(v.string()),
    senderName: v.string(),
    recipientLabel: v.string(),
    originalText: v.string(),
    translatedText: v.string(),
    targetLanguageCode: v.string(),
    speaker: v.union(v.literal('priya'), v.literal('shubh')),
    giftType: v.optional(
      v.union(
        v.literal('flower'),
        v.literal('sweets'),
        v.literal('diya'),
        v.literal('heart'),
      ),
    ),
    audioStorageId: v.optional(v.id('_storage')),
    isReminder: v.optional(v.boolean()),
    createdAt: v.number(),
  })
    .index('by_houseId_createdAt', ['houseId', 'createdAt'])
    .index('by_houseId_threadId_createdAt', ['houseId', 'threadId', 'createdAt']),
  reminders: defineTable({
    houseId: v.id('houses'),
    createdByUserId: v.id('users'),
    createdByMemberId: v.optional(v.string()),
    creatorName: v.string(),
    threadId: v.string(),
    recipientLabel: v.string(),
    originalText: v.string(),
    translatedText: v.string(),
    targetLanguageCode: v.string(),
    speaker: v.union(v.literal('priya'), v.literal('shubh')),
    audioStorageId: v.optional(v.id('_storage')),
    remindAt: v.number(),
    status: v.union(
      v.literal('scheduled'),
      v.literal('sent'),
      v.literal('cancelled'),
    ),
    scheduledFunctionId: v.optional(v.id('_scheduled_functions')),
    createdAt: v.number(),
  }).index('by_houseId_status_remindAt', ['houseId', 'status', 'remindAt']),
  housePets: defineTable({
    houseId: v.id('houses'),
    petId: v.string(),
    name: v.string(),
    species: v.union(v.literal('dog'), v.literal('cat')),
    look: v.object({
      coat: v.union(
        v.literal('apricot'),
        v.literal('cream'),
        v.literal('cocoa'),
        v.literal('tuxedo'),
        v.literal('dalmatian'),
      ),
      ears: v.union(v.literal('floppy'), v.literal('pointy'), v.literal('long')),
      tail: v.union(v.literal('curved'), v.literal('curly'), v.literal('stubby')),
      collar: v.union(
        v.literal('red'),
        v.literal('teal'),
        v.literal('gold'),
        v.literal('berry'),
        v.literal('none'),
      ),
      size: v.union(v.literal('small'), v.literal('medium'), v.literal('large')),
    }),
    updatedAt: v.number(),
  })
    .index('by_houseId', ['houseId'])
    .index('by_houseId_petId', ['houseId', 'petId']),
  memberLocations: defineTable({
    houseId: v.id('houses'),
    memberId: v.string(),
    roomId: v.string(),
    x: v.number(),
    z: v.number(),
  })
    .index('by_houseId', ['houseId'])
    .index('by_houseId_memberId', ['houseId', 'memberId']),
  memories: defineTable({
    houseId: v.id('houses'),
    kind: v.union(v.literal('frame'), v.literal('shelf')),
    roomId: v.string(),
    slotId: v.string(),
    x: v.number(),
    y: v.number(),
    z: v.number(),
    title: v.string(),
    imageStorageId: v.id('_storage'),
    createdByUserId: v.id('users'),
    createdByMemberId: v.optional(v.string()),
    creatorName: v.string(),
    voiceAudioStorageId: v.optional(v.id('_storage')),
    voiceTranscript: v.optional(v.string()),
    voiceLanguageCode: v.optional(v.string()),
    voiceRecordedByUserId: v.optional(v.id('users')),
    voiceRecordedByMemberId: v.optional(v.string()),
    voiceRecordedByName: v.optional(v.string()),
    voiceRecordedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_houseId_createdAt', ['houseId', 'createdAt'])
    .index('by_houseId_roomId', ['houseId', 'roomId'])
    .index('by_houseId_roomId_slotId', ['houseId', 'roomId', 'slotId']),
});
