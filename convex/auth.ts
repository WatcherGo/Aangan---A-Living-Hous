import type {
  FunctionReference_future,
  GenericDataModel,
  GenericMutationCtx,
  RegisteredMutation,
  ReturnValueForOptionalValidator,
} from 'convex/server';
import { ConvexError, GenericId, ObjectType, PropertyValidators, Validator, v } from 'convex/values';
import { setupConvexAuth } from '@convex-dev/auth/server';
import { components, internal } from './_generated/api';
import { isCommonPassword } from './commonPasswords';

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

type BoundAuthCtx = GenericMutationCtx<GenericDataModel> & {
  convexAuth: {
    completeSignUp: (args: {
      profile: AuthProfile;
      authenticatedBy: object;
    }) => Promise<{
      accessToken: string;
      refreshToken: string;
      refreshTokenExpiresAt: number;
      userId: string;
    }>;
    completeSignIn: (args: {
      userId: string;
      profile: AuthProfile;
      authenticatedBy: object;
    }) => Promise<{
      accessToken: string;
      refreshToken: string;
      refreshTokenExpiresAt: number;
      userId: string;
    }>;
  };
};

type AuthWithBind = ReturnType<typeof setupConvexAuth<'users'>> & {
  bindMethod: (options: {
    name: 'usernamePassword';
    createUser: FunctionReference_future<
      'mutation',
      'internal',
      { method: { name: 'usernamePassword'; profile: AuthProfile } },
      GenericId<'users'>
    >;
  }) => {
    authMutation: <
      ArgsValidator extends PropertyValidators,
      ReturnsValidator extends PropertyValidators | Validator<unknown, 'required', string> | void,
      ReturnValue extends ReturnValueForOptionalValidator<ReturnsValidator> = ReturnValueForOptionalValidator<ReturnsValidator>,
    >(fn: {
      args: ArgsValidator;
      returns?: ReturnsValidator;
      handler: (ctx: BoundAuthCtx, args: ObjectType<ArgsValidator>) => ReturnValue;
    }) => RegisteredMutation<'public', ObjectType<ArgsValidator>, ReturnValue>;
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

const { authMutation } = (auth as AuthWithBind).bindMethod({
  name: 'usernamePassword',
  createUser: internal.users.createUserPassword,
});

export const signUpWithUsernamePassword = authMutation({
  args: {
    username: v.string(),
    password: v.string(),
  },
  returns: vSignUpResult,
  handler: async (ctx, { username, password }) => {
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
  handler: async (ctx, { username, password }) => {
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
