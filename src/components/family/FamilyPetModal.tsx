import React, { useState } from 'react';
import { DEFAULT_HOUSE_PET_LOOK } from '../../services/housePetsStorage';
import {
  COAT_ORDER,
  COLLAR_ORDER,
  CoatStyle,
  CollarStyle,
  DogSizeStyle,
  EAR_ORDER,
  EarStyle,
  SIZE_ORDER,
  TAIL_ORDER,
  TailStyle,
} from '../../types/customization';
import { HousePet, PetSpecies } from '../../types/pet';

interface FamilyPetModalProps {
  initialPet?: HousePet | null;
  onSave: (pet: HousePet, isNew: boolean) => Promise<void> | void;
  onDelete?: (petId: string) => Promise<void> | void;
  onClose: () => void;
}

const DOG_COAT_OPTIONS: Record<CoatStyle, { label: string; color: string }> = {
  apricot: { label: 'Apricot', color: '#D9822B' },
  cream: { label: 'Cream', color: '#ECCE94' },
  cocoa: { label: 'Cocoa', color: '#7D4D30' },
  tuxedo: { label: 'Tuxedo', color: '#2F333B' },
  dalmatian: { label: 'Spotted', color: '#F5F2EA' },
};

const CAT_COAT_OPTIONS: Record<CoatStyle, { label: string; color: string }> = {
  tuxedo: { label: 'Blue Grey', color: '#7392B5' },
  cream: { label: 'Sand', color: '#DFCBB5' },
  apricot: { label: 'Ginger', color: '#F27D31' },
  cocoa: { label: 'Cinnamon', color: '#AC7143' },
  dalmatian: { label: 'Calico', color: '#EA5C16' },
};

const EAR_LABELS: Record<EarStyle, string> = {
  floppy: 'Floppy',
  pointy: 'Pointy',
  long: 'Long',
};

const TAIL_LABELS: Record<TailStyle, string> = {
  curved: 'Curved',
  curly: 'Curly',
  stubby: 'Stubby',
};

const COLLAR_OPTIONS: Record<CollarStyle, { label: string; color: string | null }> = {
  red: { label: 'Red', color: '#D93829' },
  teal: { label: 'Teal', color: '#22A89C' },
  gold: { label: 'Gold', color: '#E6B325' },
  berry: { label: 'Berry', color: '#A83B74' },
  none: { label: 'None', color: null },
};

const SIZE_LABELS: Record<DogSizeStyle, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
};

function createPetId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 18);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${slug || 'pet'}-${suffix}`;
}

export const FamilyPetModal: React.FC<FamilyPetModalProps> = ({
  initialPet,
  onSave,
  onDelete,
  onClose,
}) => {
  const isNew = !initialPet;
  const [name, setName] = useState(initialPet?.name ?? '');
  const [species, setSpecies] = useState<PetSpecies>(initialPet?.species ?? 'dog');
  const [coat, setCoat] = useState<CoatStyle>(
    initialPet?.look.coat ?? DEFAULT_HOUSE_PET_LOOK.coat,
  );
  const [coatTouched, setCoatTouched] = useState(!isNew);
  const [ears, setEars] = useState<EarStyle>(
    initialPet?.look.ears ?? DEFAULT_HOUSE_PET_LOOK.ears,
  );
  const [earsTouched, setEarsTouched] = useState(!isNew);
  const [tail, setTail] = useState<TailStyle>(
    initialPet?.look.tail ?? DEFAULT_HOUSE_PET_LOOK.tail,
  );
  const [collar, setCollar] = useState<CollarStyle>(
    initialPet?.look.collar ?? DEFAULT_HOUSE_PET_LOOK.collar,
  );
  const [size, setSize] = useState<DogSizeStyle>(
    initialPet?.look.size ?? DEFAULT_HOUSE_PET_LOOK.size,
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSelectSpecies = (nextSpecies: PetSpecies) => {
    setSpecies(nextSpecies);
    if (isNew && !earsTouched) {
      setEars(nextSpecies === 'cat' ? 'pointy' : 'floppy');
    }
    if (isNew && !coatTouched) {
      setCoat(nextSpecies === 'cat' ? 'tuxedo' : DEFAULT_HOUSE_PET_LOOK.coat);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, 24);
    if (!cleanName) {
      setErrorMsg('Enter a pet name.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      const pet: HousePet = {
        id: initialPet?.id ?? createPetId(cleanName),
        name: cleanName,
        species,
        look: {
          coat,
          ears,
          tail,
          collar,
          size,
        },
      };
      await onSave(pet, isNew);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save pet.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!initialPet || !onDelete) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await onDelete(initialPet.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not remove pet.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1d1b18]/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? 'Add family pet' : 'Edit family pet'}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-[#f6f2e8] border-2 border-[#1d1b18] p-4 flex flex-col gap-3 shadow-[5px_5px_0_#1d1b18] max-h-[88dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-pixel-display text-[11px] text-[#1d1b18] uppercase">
            {isNew ? 'ADD FAMILY PET' : 'EDIT PET'}
          </h2>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="bg-white border-2 border-[#1d1b18] px-2 py-0.5 font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer"
          >
            X
          </button>
        </div>

        {errorMsg ? (
          <div className="bg-[#f9e1dc] border-2 border-[#b93524] px-2.5 py-1.5 font-pixel-body text-lg leading-tight text-[#7a1e13]">
            {errorMsg}
          </div>
        ) : null}

        <label className="flex flex-col gap-1">
          <span className="font-pixel-display text-[8px] text-[#575045] uppercase">NAME</span>
          <input
            type="text"
            value={name}
            maxLength={24}
            placeholder="e.g. Mochi, Bruno"
            onChange={(e) => setName(e.target.value)}
            className="bg-white border-2 border-[#1d1b18] px-2.5 py-2 font-pixel-body text-xl text-[#1d1b18] focus:outline-none"
          />
        </label>

        <div className="flex flex-col gap-1">
          <span className="font-pixel-display text-[8px] text-[#575045] uppercase">TYPE</span>
          <div className="grid grid-cols-2 gap-1.5">
            {(['dog', 'cat'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => handleSelectSpecies(option)}
                className={`min-h-[34px] border-2 border-[#1d1b18] font-pixel-display text-[9px] uppercase cursor-pointer ${
                  species === option
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : 'bg-white text-[#1d1b18]'
                }`}
              >
                {option === 'dog' ? 'DOG' : 'CAT'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="font-pixel-display text-[8px] text-[#575045] uppercase">COAT</span>
          <div className="flex flex-wrap gap-1.5">
            {COAT_ORDER.map((option) => {
              const active = coat === option;
              const info = (species === 'cat' ? CAT_COAT_OPTIONS : DOG_COAT_OPTIONS)[option];
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    setCoat(option);
                    setCoatTouched(true);
                  }}
                  className={`px-2 py-1 border-2 flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? 'border-[#1d1b18] bg-[#1d1b18] text-[#f6f2e8]'
                      : 'border-[#575045] bg-white text-[#1d1b18]'
                  }`}
                >
                  <span
                    className="w-3 h-3 border border-[#1d1b18] shrink-0"
                    style={{ backgroundColor: info.color }}
                  />
                  <span className="font-pixel-display text-[7px] uppercase">{info.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-pixel-display text-[8px] text-[#575045] uppercase">EARS</span>
          <div className="grid grid-cols-3 gap-1.5">
            {EAR_ORDER.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setEars(option);
                  setEarsTouched(true);
                }}
                className={`min-h-[32px] border-2 border-[#1d1b18] font-pixel-display text-[7px] uppercase cursor-pointer ${
                  ears === option
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : 'bg-white text-[#1d1b18]'
                }`}
              >
                {EAR_LABELS[option]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-pixel-display text-[8px] text-[#575045] uppercase">TAIL</span>
          <div className="grid grid-cols-3 gap-1.5">
            {TAIL_ORDER.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setTail(option)}
                className={`min-h-[32px] border-2 border-[#1d1b18] font-pixel-display text-[7px] uppercase cursor-pointer ${
                  tail === option
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : 'bg-white text-[#1d1b18]'
                }`}
              >
                {TAIL_LABELS[option]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="font-pixel-display text-[8px] text-[#575045] uppercase">COLLAR</span>
          <div className="flex flex-wrap gap-1.5">
            {COLLAR_ORDER.map((option) => {
              const active = collar === option;
              const info = COLLAR_OPTIONS[option];
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setCollar(option)}
                  className={`px-2 py-1 border-2 flex items-center gap-1.5 cursor-pointer ${
                    active
                      ? 'border-[#1d1b18] bg-[#1d1b18] text-[#f6f2e8]'
                      : 'border-[#575045] bg-white text-[#1d1b18]'
                  }`}
                >
                  {info.color ? (
                    <span
                      className="w-3 h-3 border border-[#1d1b18] shrink-0"
                      style={{ backgroundColor: info.color }}
                    />
                  ) : null}
                  <span className="font-pixel-display text-[7px] uppercase">{info.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-pixel-display text-[8px] text-[#575045] uppercase">SIZE</span>
          <div className="grid grid-cols-3 gap-1.5">
            {SIZE_ORDER.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setSize(option)}
                className={`min-h-[32px] border-2 border-[#1d1b18] font-pixel-display text-[7px] uppercase cursor-pointer ${
                  size === option
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : 'bg-white text-[#1d1b18]'
                }`}
              >
                {SIZE_LABELS[option]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          {!isNew && onDelete ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleDelete}
              className={`border-2 border-[#1d1b18] min-h-[38px] px-2.5 font-pixel-display text-[8px] cursor-pointer disabled:opacity-60 ${
                confirmDelete ? 'bg-[#7a1e13] text-white' : 'bg-[#b93524] text-white'
              }`}
            >
              {confirmDelete ? 'CONFIRM?' : 'REMOVE'}
            </button>
          ) : null}
          <button
            type="submit"
            disabled={busy}
            className="pixel-btn-primary flex-1 min-h-[38px] font-pixel-display text-[9px] disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'SAVING...' : isNew ? 'ADD PET' : 'SAVE PET'}
          </button>
        </div>
      </form>
    </div>
  );
};
