import { ConvexError, v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { requireHouseMember } from './houseAuth';

const MAX_HOUSE_PETS = 3;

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
  returns: v.array(housePetValidator),
  handler: async (ctx) => {
    const { houseId } = await requireHouseMember(ctx);

    const docs = await ctx.db
      .query('housePets')
      .withIndex('by_houseId', (q) => q.eq('houseId', houseId))
      .collect();

    docs.sort((a, b) => a._creationTime - b._creationTime);

    return docs.map((doc) => ({
      id: doc.petId,
      name: doc.name,
      species: doc.species,
      look: doc.look,
    }));
  },
});

export const upsertPet = mutation({
  args: {
    pet: housePetValidator,
  },
  returns: housePetValidator,
  handler: async (ctx, args) => {
    const { houseId } = await requireHouseMember(ctx);
    const petId = sanitizePetId(args.pet.id);
    const name = sanitizePetName(args.pet.name);
    const now = Date.now();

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
    const { houseId } = await requireHouseMember(ctx);
    const petId = sanitizePetId(args.petId);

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
