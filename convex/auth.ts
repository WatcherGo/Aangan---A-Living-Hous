import type {
  FunctionReference_future,
  GenericMutationCtx,
  RegisteredMutation,
  ReturnValueForOptionalValidator,
} from 'convex/server';
import { ConvexError, GenericId, ObjectType, PropertyValidators, Validator, v } from 'convex/values';
import { setupConvexAuth } from '@convex-dev/auth/server';
import { components, internal } from './_generated/api';
import type { DataModel, Id } from './_generated/dataModel';
import { isCommonPassword } from './commonPasswords';
import { reserveDailyDemoHouseSlot } from './demoLimits';

const MAX_EMAIL_LENGTH = 100;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 100;
const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

const vTokenBundle = v.object({
  accessToken: v.string(),
  refreshToken: v.string(),
  refreshTokenExpiresAt: v.number(),
  userId: v.string(),
});

const vSignInComplete = v.object({
  status: v.literal('complete'),
  tokens: vTokenBundle,
});

const vUsernameError = v.union(
  v.object({ error: v.literal('USERNAME_TOO_SHORT'), minimumLength: v.number() }),
  v.object({ error: v.literal('USERNAME_TOO_LONG'), maximumLength: v.number() }),
  v.object({ error: v.literal('USERNAME_HAS_SURROUNDING_WHITESPACE') }),
  v.object({ error: v.literal('USERNAME_HAS_INVALID_CHARACTERS') }),
  v.object({ error: v.literal('USERNAME_TAKEN') }),
);

const vSetPasswordError = v.union(
  v.object({ error: v.literal('PASSWORD_TOO_SHORT'), minimumLength: v.number() }),
  v.object({ error: v.literal('PASSWORD_TOO_LONG'), maximumLength: v.number() }),
  v.object({ error: v.literal('PASSWORD_HAS_SURROUNDING_WHITESPACE') }),
  v.object({ error: v.literal('PASSWORD_TOO_COMMON') }),
);

const vVerifyPasswordError = v.union(
  v.object({ error: v.literal('PASSWORD_TOO_SHORT'), minimumLength: v.number() }),
  v.object({ error: v.literal('PASSWORD_TOO_LONG'), maximumLength: v.number() }),
  v.object({ error: v.literal('PASSWORD_HAS_SURROUNDING_WHITESPACE') }),
  v.object({ error: v.literal('INVALID_CREDENTIALS') }),
  v.object({ error: v.literal('RATE_LIMITED'), retryAfterMs: v.number() }),
);

const vSignUpResult = v.union(
  vSignInComplete,
  v.object({
    status: v.literal('error'),
    userError: v.union(vSetPasswordError, vUsernameError),
  }),
);

const vSignInResult = v.union(
  vSignInComplete,
  v.object({
    status: v.literal('error'),
    userError: v.union(
      vVerifyPasswordError,
      v.object({ error: v.literal('USER_NOT_FOUND') }),
    ),
  }),
);

type AuthProfile = { username: string };
type DemoProfile = { label: string };

type BoundAuthCtx<TProfile extends object = AuthProfile> = GenericMutationCtx<DataModel> & {
  convexAuth: {
    completeSignUp: (args: {
      profile: TProfile;
      authenticatedBy: object;
    }) => Promise<{
      accessToken: string;
      refreshToken: string;
      refreshTokenExpiresAt: number;
      userId: string;
    }>;
    completeSignIn: (args: {
      userId: string;
      profile: TProfile;
      authenticatedBy: object;
    }) => Promise<{
      accessToken: string;
      refreshToken: string;
      refreshTokenExpiresAt: number;
      userId: string;
    }>;
  };
};

type BoundAuthMutation<TProfile extends object> = <
  ArgsValidator extends PropertyValidators,
  ReturnsValidator extends PropertyValidators | Validator<unknown, 'required', string> | void,
  ReturnValue extends ReturnValueForOptionalValidator<ReturnsValidator> = ReturnValueForOptionalValidator<ReturnsValidator>,
>(fn: {
  args: ArgsValidator;
  returns?: ReturnsValidator;
  handler: (ctx: BoundAuthCtx<TProfile>, args: ObjectType<ArgsValidator>) => ReturnValue;
}) => RegisteredMutation<'public', ObjectType<ArgsValidator>, ReturnValue>;

type AuthWithBind = ReturnType<typeof setupConvexAuth<'users'>> & {
  bindMethod: {
    (options: {
      name: 'usernamePassword';
      createUser: FunctionReference_future<
        'mutation',
        'internal',
        { method: { name: 'usernamePassword'; profile: AuthProfile } },
        GenericId<'users'>
      >;
    }): { authMutation: BoundAuthMutation<AuthProfile> };
    (options: {
      name: 'demoHouse';
      createUser: FunctionReference_future<
        'mutation',
        'internal',
        { method: { name: 'demoHouse'; profile: DemoProfile } },
        GenericId<'users'>
      >;
    }): { authMutation: BoundAuthMutation<DemoProfile> };
  };
};

function validateEmailInput(email: string) {
  const codePointCount = [...email.normalize('NFC')].length;
  if (codePointCount === 0) {
    return { error: 'USERNAME_TOO_SHORT' as const, minimumLength: 3 };
  }
  if (codePointCount > MAX_EMAIL_LENGTH) {
    return { error: 'USERNAME_TOO_LONG' as const, maximumLength: MAX_EMAIL_LENGTH };
  }
  if (!EMAIL_RE.test(email)) {
    return { error: 'USERNAME_HAS_INVALID_CHARACTERS' as const };
  }
  return null;
}

function validatePasswordInput(password: string) {
  if (/^\s|\s$/u.test(password)) {
    return { error: 'PASSWORD_HAS_SURROUNDING_WHITESPACE' as const };
  }
  const codePointCount = [...password].length;
  if (codePointCount < MIN_PASSWORD_LENGTH) {
    return { error: 'PASSWORD_TOO_SHORT' as const, minimumLength: MIN_PASSWORD_LENGTH };
  }
  if (codePointCount > MAX_PASSWORD_LENGTH) {
    return { error: 'PASSWORD_TOO_LONG' as const, maximumLength: MAX_PASSWORD_LENGTH };
  }
  if (isCommonPassword(password)) {
    return { error: 'PASSWORD_TOO_COMMON' as const };
  }
  return null;
}

const auth = setupConvexAuth({ component: components.auth });
export const { signOut, refreshSession, isAuthenticated } = auth;

const authMutation: BoundAuthMutation<AuthProfile> = (auth as AuthWithBind).bindMethod({
  name: 'usernamePassword',
  createUser: internal.users.createUserPassword,
}).authMutation;

export const signUpWithUsernamePassword = authMutation({
  args: {
    username: v.string(),
    password: v.string(),
  },
  returns: vSignUpResult,
  handler: async (ctx: BoundAuthCtx<AuthProfile>, { username, password }: { username: string; password: string }) => {
    const email = username.trim().toLowerCase();
    const emailError = validateEmailInput(email);
    if (emailError !== null) {
      return { status: 'error' as const, userError: emailError };
    }

    const passwordError = validatePasswordInput(password);
    if (passwordError !== null) {
      return { status: 'error' as const, userError: passwordError };
    }

    const existing = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, {
      username: email,
    });
    if (existing !== null) {
      return {
        status: 'error' as const,
        userError: { error: 'USERNAME_TAKEN' as const },
      };
    }

    const tokens = await ctx.convexAuth.completeSignUp({
      profile: { username: email },
      authenticatedBy: components.authPassword,
    });

    const setUsernameResult = await ctx.runMutation(components.authUsername.public.setUsername, {
      userId: tokens.userId,
      username: email,
    });
    if (!setUsernameResult.success) {
      throw new ConvexError(setUsernameResult.userError);
    }

    const setPasswordResult = await ctx.runMutation(
      components.authPassword.public._internal_dangerous_setPassword,
      {
        userId: tokens.userId,
        password,
        minimumLength: MIN_PASSWORD_LENGTH,
      },
    );
    if (!setPasswordResult.success) {
      // Throwing rolls back completeSignUp and setUsername atomically.
      throw new ConvexError(setPasswordResult.userError);
    }

    return { status: 'complete' as const, tokens };
  },
});

export const signInWithUsernamePassword = authMutation({
  args: {
    username: v.string(),
    password: v.string(),
  },
  returns: vSignInResult,
  handler: async (ctx: BoundAuthCtx<AuthProfile>, { username, password }: { username: string; password: string }) => {
    const email = username.trim().toLowerCase();
    if ([...email.normalize('NFC')].length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(email)) {
      return {
        status: 'error' as const,
        userError: { error: 'USER_NOT_FOUND' as const },
      };
    }

    const userId = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, {
      username: email,
    });
    if (userId === null) {
      return {
        status: 'error' as const,
        userError: { error: 'USER_NOT_FOUND' as const },
      };
    }

    const verifyResult = await ctx.runMutation(components.authPassword.public.verifyPassword, {
      userId,
      password,
    });
    if (!verifyResult.success) {
      return { status: 'error' as const, userError: verifyResult.userError };
    }

    const tokens = await ctx.convexAuth.completeSignIn({
      userId,
      profile: { username: email },
      authenticatedBy: components.authPassword,
    });
    return { status: 'complete' as const, tokens };
  },
});

const DEMO_INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateDemoInviteCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = 'DM';
  for (let i = 0; i < 6; i++) {
    code += DEMO_INVITE_ALPHABET[bytes[i] % DEMO_INVITE_ALPHABET.length];
  }
  return code;
}

const DEMO_SAMPLE_MEMBERS = [
  {
    memberId: 'amma',
    name: 'Amma',
    relation: 'Mother',
    badgeColor: '#D9822B',
    kind: 'human' as const,
    defaultLanguageCode: 'ta-IN',
    voiceSpeaker: 'priya' as const,
    roomColors: {
      wall: '#F2E5C6',
      wallCap: '#DDD0AE',
      rugBorder: '#9A2E22',
      rugCenter: '#D9822B',
      rugSolid: '#C97B2A',
      rugCheckerAlt: '#9A2E22',
    },
  },
  {
    memberId: 'appa',
    name: 'Appa',
    relation: 'Father',
    badgeColor: '#3D6B8E',
    kind: 'human' as const,
    defaultLanguageCode: 'hi-IN',
    voiceSpeaker: 'shubh' as const,
    roomColors: {
      wall: '#D0DCE5',
      wallCap: '#B8C7D3',
      rugBorder: '#26435C',
      rugCenter: '#4E7B9C',
      rugSolid: '#3D6B8E',
      rugCheckerAlt: '#26435C',
    },
  },
  {
    memberId: 'aarav',
    name: 'Aarav',
    relation: 'Brother',
    badgeColor: '#4D9B8E',
    kind: 'human' as const,
    defaultLanguageCode: 'en-IN',
    voiceSpeaker: 'shubh' as const,
    roomColors: {
      wall: '#CEE0D1',
      wallCap: '#B5CBB8',
      rugBorder: '#2A635C',
      rugCenter: '#5A9E93',
      rugSolid: '#4D9B8E',
      rugCheckerAlt: '#2A635C',
    },
  },
  {
    memberId: 'diya',
    name: 'Diya',
    relation: 'Sister',
    badgeColor: '#C65A45',
    kind: 'human' as const,
    defaultLanguageCode: 'te-IN',
    voiceSpeaker: 'priya' as const,
    roomColors: {
      wall: '#F0D4C8',
      wallCap: '#DBBCAF',
      rugBorder: '#7D3B56',
      rugCenter: '#C46F84',
      rugSolid: '#A8556B',
      rugCheckerAlt: '#7D3B56',
    },
  },
  {
    memberId: 'dadi',
    name: 'Dadi',
    relation: 'Grandmother',
    badgeColor: '#B58939',
    kind: 'human' as const,
    defaultLanguageCode: 'gu-IN',
    voiceSpeaker: 'priya' as const,
    roomColors: {
      wall: '#E6DCC8',
      wallCap: '#D0C4AC',
      rugBorder: '#5B673D',
      rugCenter: '#B58939',
      rugSolid: '#7B8451',
      rugCheckerAlt: '#5B673D',
    },
  },
];

const vStartDemoResult = v.union(
  vSignInComplete,
  v.object({
    status: v.literal('error'),
    error: v.literal('DAILY_DEMO_LIMIT'),
  }),
);

const demoAuthMutation: BoundAuthMutation<DemoProfile> = (auth as AuthWithBind).bindMethod({
  name: 'demoHouse',
  createUser: internal.users.createDemoUser,
}).authMutation;

export const startDemoHouse = demoAuthMutation({
  args: {},
  returns: vStartDemoResult,
  handler: async (ctx: BoundAuthCtx<DemoProfile>) => {
    const allowed = await reserveDailyDemoHouseSlot(ctx);
    if (!allowed) {
      return {
        status: 'error' as const,
        error: 'DAILY_DEMO_LIMIT' as const,
      };
    }

    let inviteCode = '';
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = generateDemoInviteCode();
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
      throw new ConvexError('Could not prepare a demo house. Please try again.');
    }

    const tokens = await ctx.convexAuth.completeSignUp({
      profile: { label: 'demo-visitor' },
      authenticatedBy: components.auth,
    });
    const userId = tokens.userId as Id<'users'>;
    const now = Date.now();

    const houseId = await ctx.db.insert('houses', {
      name: 'Demo Courtyard',
      inviteCode,
      createdBy: userId,
      createdAt: now,
      petsInitialized: true,
      isDemo: true,
      demoSarvamCalls: 0,
    });

    await ctx.db.insert('houseMembers', {
      houseId,
      userId,
      role: 'owner',
      claimedMemberId: 'aarav',
      joinedAt: now,
    });

    const DAY_MS = 24 * 60 * 60 * 1000;
    const DEMO_LAST_CALLED_OFFSET_MS: Record<string, number> = {
      amma: 5 * DAY_MS,
      appa: 2 * DAY_MS,
      aarav: 6 * 60 * 60 * 1000,
      diya: 4 * DAY_MS,
      dadi: 9 * DAY_MS,
    };

    for (const member of DEMO_SAMPLE_MEMBERS) {
      const offset = DEMO_LAST_CALLED_OFFSET_MS[member.memberId];
      await ctx.db.insert('familyMembers', {
        houseId,
        ...member,
        ...(offset !== undefined ? { lastCalledAt: now - offset } : {}),
        updatedAt: now,
      });
    }

    await ctx.db.insert('housePets', {
      houseId,
      petId: 'default-dog',
      name: 'Pixi',
      species: 'dog',
      look: {
        coat: 'apricot',
        ears: 'floppy',
        tail: 'curved',
        collar: 'red',
        size: 'medium',
      },
      updatedAt: now,
    });

    // Two sample messages (no phone numbers, no dummy audio storage files)
    await ctx.db.insert('chatMessages', {
      houseId,
      threadId: 'amma',
      senderUserId: userId,
      senderMemberId: 'amma',
      senderName: 'Amma',
      recipientLabel: 'Aarav',
      originalText: 'Did you have lunch? Message me when you reach home.',
      translatedText: 'சாப்பிட்டீர்களா? வீட்டுக்கு வந்ததும் தகவல் அனுப்புங்கள்.',
      targetLanguageCode: 'ta-IN',
      speaker: 'priya',
      createdAt: now - 120_000,
    });

    await ctx.db.insert('chatMessages', {
      houseId,
      threadId: 'family-group',
      senderUserId: userId,
      senderMemberId: 'appa',
      senderName: 'Appa',
      recipientLabel: 'Family Group',
      originalText: 'Evening tea at 6 pm in the courtyard today.',
      translatedText: 'आज शाम 6 बजे आंगन में चाय होगी।',
      targetLanguageCode: 'hi-IN',
      speaker: 'shubh',
      createdAt: now - 60_000,
    });

    return { status: 'complete' as const, tokens };
  },
});
