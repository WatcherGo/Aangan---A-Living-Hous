import { v } from 'convex/values';
import { internalMutation } from './_generated/server';

export const createUserPassword = internalMutation({
  args: {
    method: v.object({
      name: v.literal('usernamePassword'),
      profile: v.object({
        username: v.string(),
      }),
    }),
  },
  returns: v.id('users'),
  handler: async (ctx, args) => {
    return await ctx.db.insert('users', {
      username: args.method.profile.username,
      createdAt: Date.now(),
    });
  },
});

export const createDemoUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal('demoHouse'),
      profile: v.object({
        label: v.string(),
      }),
    }),
  },
  returns: v.id('users'),
  handler: async (ctx, args) => {
    return await ctx.db.insert('users', {
      username: args.method.profile.label,
      createdAt: Date.now(),
      isDemo: true,
    });
  },
});
