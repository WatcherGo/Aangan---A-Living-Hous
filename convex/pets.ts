import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { getHouseMemberOrNull, requireHouseMember } from './houseAuth';

const MAX_HOUSE_PETS = 3;

const DEFAULT_HOUSE_PET = {
  id: 'default-dog',
  name: 'Pixi',
  species: 'dog' as const,
  look: {
    coat: 'apricot' as const,
    ears: 'floppy' as const,
    tail: 'curved' as const,
    collar: 'red' as const,
    size: 'medium' as const,
  },
};

const petLookValidator = v.object({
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
});

const housePetValidator = v.object({
  id: v.string(),
  name: v.string(),
  species: v.union(v.literal('dog'), v.literal('cat')),
  look: petLookValidator,
});

function sanitizePetId(raw: string): string {
  const id = raw.trim().slice(0, 48);
  if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new ConvexError('Invalid pet ID.');
  }
  return id;
}

function sanitizePetName(raw: string): string {
  const name = raw.trim().slice(0, 24);
  if (!name) {
    throw new ConvexError('Enter a pet name.');
  }
  return name;
}

export const listPets = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      pets: v.array(housePetValidator),
      needsDefaultSeed: v.boolean(),
    }),
  ),
  handler: async (ctx) => {
    const houseCtx = await getHouseMemberOrNull(ctx);
    if (!houseCtx) {
      return null;
    }
    const { houseId, house } = houseCtx;

    const docs = await ctx.db
      .query('housePets')
      .withIndex('by_houseId', (q) => q.eq('houseId', houseId))
      .collect();

    docs.sort((a, b) => a._creationTime - b._creationTime);

    return {
      pets: docs.map((doc) => ({
        id: doc.petId,
        name: doc.name,
        species: doc.species,
        look: doc.look,
      })),
      needsDefaultSeed: !house.petsInitialized && docs.length === 0,
    };
  },
});

export const ensureDefaultPet = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const { houseId, house } = await requireHouseMember(ctx);
    if (house.petsInitialized) {
      return null;
    }

    const existing = await ctx.db
      .query('housePets')
      .withIndex('by_houseId', (q) => q.eq('houseId', houseId))
      .first();

    await ctx.db.patch(houseId, { petsInitialized: true });

    if (!existing) {
      await ctx.db.insert('housePets', {
        houseId,
        petId: DEFAULT_HOUSE_PET.id,
        name: DEFAULT_HOUSE_PET.name,
        species: DEFAULT_HOUSE_PET.species,
        look: DEFAULT_HOUSE_PET.look,
        updatedAt: Date.now(),
      });
    }

    return null;
  },
});

export const upsertPet = mutation({
  args: {
    pet: housePetValidator,
  },
  returns: housePetValidator,
  handler: async (ctx, args) => {
    const { houseId, house } = await requireHouseMember(ctx);
    const petId = sanitizePetId(args.pet.id);
    const name = sanitizePetName(args.pet.name);
    const now = Date.now();

    if (!house.petsInitialized) {
      await ctx.db.patch(houseId, { petsInitialized: true });
    }

    const existing = await ctx.db
      .query('housePets')
      .withIndex('by_houseId_petId', (q) =>
        q.eq('houseId', houseId).eq('petId', petId),
      )
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        name,
        species: args.pet.species,
        look: args.pet.look,
        updatedAt: now,
      });
    } else {
      const currentPets = await ctx.db
        .query('housePets')
        .withIndex('by_houseId', (q) => q.eq('houseId', houseId))
        .collect();

      if (currentPets.length >= MAX_HOUSE_PETS) {
        throw new ConvexError(`You can add up to ${MAX_HOUSE_PETS} pets per house.`);
      }

      await ctx.db.insert('housePets', {
        houseId,
        petId,
        name,
        species: args.pet.species,
        look: args.pet.look,
        updatedAt: now,
      });
    }

    return {
      id: petId,
      name,
      species: args.pet.species,
      look: args.pet.look,
    };
  },
});

export const deletePet = mutation({
  args: {
    petId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { houseId, house } = await requireHouseMember(ctx);
    const petId = sanitizePetId(args.petId);

    if (!house.petsInitialized) {
      await ctx.db.patch(houseId, { petsInitialized: true });
    }

    const existing = await ctx.db
      .query('housePets')
      .withIndex('by_houseId_petId', (q) =>
        q.eq('houseId', houseId).eq('petId', petId),
      )
      .first();

    if (existing) {
      await ctx.db.delete(existing._id);
    }

    return null;
  },
});
