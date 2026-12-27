import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  users: defineTable({
    username: v.string(),
    createdAt: v.number(),
  }),
  houses: defineTable({
    name: v.string(),
    inviteCode: v.string(),
    createdBy: v.id('users'),
    createdAt: v.number(),
  }).index('by_inviteCode', ['inviteCode']),
  houseMembers: defineTable({
    houseId: v.id('houses'),
    userId: v.id('users'),
    role: v.union(v.literal('owner'), v.literal('member')),
    joinedAt: v.number(),
  })
    .index('by_userId', ['userId'])
    .index('by_houseId', ['houseId'])
    .index('by_houseId_userId', ['houseId', 'userId']),
});
