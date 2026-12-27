import React, { useState } from 'react';
import { useMutation } from 'convex/react';
import { ConvexError } from 'convex/values';
import { Home, LogOut, Ticket } from 'lucide-react';
import { api } from '../../../convex/_generated/api';

interface HouseGateScreenProps {
  onSignOut: () => Promise<void> | void;
  onTryDemo: () => void;
}

type HouseTab = 'create' | 'join';

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ConvexError && typeof err.data === 'string') {
    return err.data;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

export const HouseGateScreen: React.FC<HouseGateScreenProps> = ({
  onSignOut,
  onTryDemo,
}) => {
  const createHouse = useMutation(api.houses.createHouse);
  const joinHouse = useMutation(api.houses.joinHouse);

  const [tab, setTab] = useState<HouseTab>('create');
  const [houseName, setHouseName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = houseName.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setErrorMsg('House name must be 2 to 40 characters.');
      return;
    }
    setBusy(true);
    try {
      await createHouse({ name: trimmed });
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Could not create house.'));
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const code = inviteCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4 || code.length > 12) {
      setErrorMsg('Enter a valid invite code.');
      return;
    }
    setBusy(true);
    try {
      await joinHouse({ inviteCode: code });
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Could not join house.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full h-dvh bg-[#eae4d3] flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-[420px] bg-[#f6f2e8] pixel-box p-5 flex flex-col gap-4 my-auto">
        <div className="border-b-2 border-[#1d1b18] pb-3 flex items-center justify-between gap-2">
          <div>
            <h1 className="font-pixel-display text-xs text-[#1d1b18]">YOUR HOUSE</h1>
            <p className="font-pixel-body text-xl text-[#575045] leading-none mt-1">
              Create a house or join with an invite code
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onSignOut}
            aria-label="Sign out"
            className="pixel-btn-surface min-h-[38px] px-2.5 flex items-center gap-1.5 font-pixel-display text-[8px] cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>SIGN OUT</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTab('create');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] font-pixel-display text-[9px] cursor-pointer flex items-center justify-center gap-1.5 ${
              tab === 'create' ? 'pixel-btn-primary' : 'pixel-btn-surface'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            <span>CREATE HOUSE</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setTab('join');
              setErrorMsg(null);
            }}
            className={`min-h-[40px] font-pixel-display text-[9px] cursor-pointer flex items-center justify-center gap-1.5 ${
              tab === 'join' ? 'pixel-btn-primary' : 'pixel-btn-surface'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>JOIN BY CODE</span>
          </button>
        </div>

        {tab === 'create' ? (
          <form onSubmit={handleCreate} className="flex flex-col gap-3">
            <label htmlFor="house-name" className="flex flex-col gap-1">
              <span className="font-pixel-display text-[9px] text-[#1d1b18]">HOUSE NAME</span>
              <input
                id="house-name"
                type="text"
                value={houseName}
                onChange={(e) => setHouseName(e.target.value)}
                maxLength={40}
                disabled={busy}
                placeholder="e.g. Sharma Courtyard"
                className="w-full min-h-[42px] bg-[#ffffff] border-2 border-[#1d1b18] px-3 font-pixel-body text-xl text-[#1d1b18] placeholder:text-[#6b6356]"
                required
              />
            </label>

            {errorMsg ? (
              <div
                role="alert"
                className="bg-[#fbe8e5] border-2 border-[#701c11] px-3 py-2 font-pixel-body text-xl text-[#701c11]"
              >
                {errorMsg}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="pixel-btn-primary w-full min-h-[46px] font-pixel-display text-[11px] cursor-pointer"
            >
              {busy ? 'CREATING...' : 'CREATE HOUSE'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoin} className="flex flex-col gap-3">
            <label htmlFor="house-invite-code" className="flex flex-col gap-1">
              <span className="font-pixel-display text-[9px] text-[#1d1b18]">INVITE CODE</span>
              <input
                id="house-invite-code"
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                maxLength={12}
                disabled={busy}
                placeholder="e.g. K7M9P2"
                className="w-full min-h-[42px] bg-[#ffffff] border-2 border-[#1d1b18] px-3 font-pixel-display text-sm tracking-widest text-[#1d1b18] placeholder:text-[#6b6356] placeholder:font-pixel-body placeholder:tracking-normal placeholder:text-xl"
                required
              />
            </label>

            {errorMsg ? (
              <div
                role="alert"
                className="bg-[#fbe8e5] border-2 border-[#701c11] px-3 py-2 font-pixel-body text-xl text-[#701c11]"
              >
                {errorMsg}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="pixel-btn-primary w-full min-h-[46px] font-pixel-display text-[11px] cursor-pointer"
            >
              {busy ? 'JOINING...' : 'JOIN HOUSE'}
            </button>
          </form>
        )}

        <div className="border-t-2 border-[#d5cdba] pt-3 flex flex-col gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onTryDemo}
            className="pixel-btn-surface w-full min-h-[40px] font-pixel-display text-[10px] cursor-pointer"
          >
            TRY DEMO INSTEAD
          </button>
        </div>
      </div>
    </div>
  );
};
