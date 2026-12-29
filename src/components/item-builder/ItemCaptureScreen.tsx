import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { formatSarvamLanguageBadge, getSarvamLanguageName } from '../../types/family';
import {
  CropRect,
  CutoutPreviewImage,
  FrameSlotId,
  PendingItemPlacement,
  PlacedRoomItem,
} from '../../types/itemCapture';
import {
  DEMO_ALBUM_ENTRIES,
  DemoAlbumEntry,
} from '../../utils/demoMemories';
import { cropImageManual } from '../../utils/itemMask';
import { BgRemovalProgress, removeBackgroundLocal } from '../../utils/localBgRemoval';
import { PixelCloseIcon, PixelPosterIcon, PixelTrashIcon } from '../pixel/PixelIcons';
import { ItemCropCanvas } from './ItemCropCanvas';
import { ItemPhotoDropzone } from './ItemPhotoDropzone';
import { LoadedItemPhoto, loadItemPhotoFile } from './loadPhotoFile';

export interface BuildRoomOption {
  id: string;
  label: string;
}

type MemoryDestinationKind = 'frame' | 'shelf';

const LIVING_ROOM_ID = 'living-room';
const SHELF_MAX_SLOTS = 9;
const DEFAULT_CROP: CropRect = { x: 0.12, y: 0.12, width: 0.76, height: 0.76 };

interface ItemCaptureScreenProps {
  rooms: BuildRoomOption[];
  savedItems: PlacedRoomItem[];
  isDemo?: boolean;
  onSaveFrameMemory?: (input: {
    roomId: string;
    slotId: FrameSlotId;
    title: string;
    photoDataUrl: string;
  }) => Promise<void>;
  onPlaceItem: (placement: PendingItemPlacement) => void;
  onOpenRoom: (roomId: string, selectedItemId?: string) => void;
  onDeleteItem: (id: string) => void;
}

export const ItemCaptureScreen: React.FC<ItemCaptureScreenProps> = ({
  rooms,
  savedItems,
  isDemo = false,
  onSaveFrameMemory,
  onPlaceItem,
  onOpenRoom,
  onDeleteItem,
}) => {
  const { t } = useI18n();
  const [photo, setPhoto] = useState<LoadedItemPhoto | null>(null);
  const [selectedAlbumEntry, setSelectedAlbumEntry] = useState<DemoAlbumEntry | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [memoryKind, setMemoryKind] = useState<MemoryDestinationKind | null>(null);
  const [selectedFrameSlot, setSelectedFrameSlot] = useState<FrameSlotId>('frame_left');
  const [savingFrame, setSavingFrame] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<BgRemovalProgress>({
    label: 'LOADING CUTOUT MODEL...',
    percent: null,
  });
  const [applyingCrop, setApplyingCrop] = useState(false);

  const [itemName, setItemName] = useState('');
  const [cutout, setCutout] = useState<CutoutPreviewImage | null>(null);
  const [cropOpen, setCropOpen] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionFailed, setActionFailed] = useState(false);

  const runIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runIdRef.current += 1;
    };
  }, []);

  const cancelInFlight = useCallback(() => {
    runIdRef.current += 1;
  }, []);

  const clearCutoutState = useCallback(() => {
    cancelInFlight();
    setItemName('');
    setMemoryKind(null);
    setSelectedFrameSlot('frame_left');
    setSavingFrame(false);
    setCutout(null);
    setCropOpen(false);
    setErrorMessage(null);
    setActionFailed(false);
    setProcessing(false);
    setProgress({ label: 'LOADING CUTOUT MODEL...', percent: null });
  }, [cancelInFlight]);

  const runLocalCutout = useCallback(async (targetPhoto: LoadedItemPhoto) => {
    const currentRunId = runIdRef.current + 1;
    runIdRef.current = currentRunId;

    setProcessing(true);
    setProgress({ label: 'LOADING CUTOUT MODEL...', percent: null });
    setErrorMessage(null);
    setCutout(null);
    setCropOpen(false);
    setActionFailed(false);

    try {
      const result = await removeBackgroundLocal(targetPhoto.dataUrl, (next) => {
        if (mountedRef.current && runIdRef.current === currentRunId) {
          setProgress(next);
        }
      });
      if (!mountedRef.current || runIdRef.current !== currentRunId) return;

      setCutout({
        dataUrl: result.dataUrl,
        width: result.width,
        height: result.height,
        source: 'polygon',
      });
    } catch (err) {
      if (!mountedRef.current || runIdRef.current !== currentRunId) return;
      const reason =
        err instanceof Error
          ? err.message
          : 'In-browser background removal failed. Use manual crop.';
      console.warn('[local-cutout] failed:', reason);
      setErrorMessage(reason);
      setActionFailed(true);
    } finally {
      if (mountedRef.current && runIdRef.current === currentRunId) {
        setProcessing(false);
      }
    }
  }, []);

  const handleEmptySelection = useCallback(() => {
    console.warn('[item-upload] no file received');
    setErrorMessage(t('memory.emptySelectionErr'));
  }, [t]);

  const handleFileSelected = useCallback(
    async (file: File) => {
      clearCutoutState();
      setLoadingPhoto(true);
      try {
        const loaded = await loadItemPhotoFile(file);
        if (!mountedRef.current) return;
        setPhoto(loaded);
        setLoadingPhoto(false);
      } catch (err) {
        if (!mountedRef.current) return;
        const reason = err instanceof Error ? err.message : t('memory.loadErr');
        console.warn('[item-upload] failed:', reason);
        setErrorMessage(reason);
        setLoadingPhoto(false);
      }
    },
    [clearCutoutState, t],
  );

  // Allow Ctrl+V / clipboard paste while MEMORY is open
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (loadingPhoto || processing || savingFrame) return;
      const items = event.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const pasted = item.getAsFile();
          if (pasted) {
            event.preventDefault();
            void handleFileSelected(pasted);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFileSelected, loadingPhoto, processing, savingFrame]);

  const handleRetakeClick = (event: React.MouseEvent<HTMLInputElement>) => {
    event.currentTarget.value = '';
  };

  const handleRetakeChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      handleEmptySelection();
      return;
    }
    void handleFileSelected(file);
  };

  const handleRemovePhoto = () => {
    setPhoto(null);
    clearCutoutState();
  };

  const handleSelectFrameKind = () => {
    cancelInFlight();
    setProcessing(false);
    setCropOpen(false);
    setActionFailed(false);
    setErrorMessage(null);
    setMemoryKind('frame');
  };

  const handleSelectShelfKind = () => {
    if (!photo) return;
    setErrorMessage(null);
    setMemoryKind('shelf');
    if (!cutout && !processing) {
      void runLocalCutout(photo);
    }
  };

  const handleApplyManualCrop = async (crop: CropRect) => {
    if (!photo) return;

    setApplyingCrop(true);
    setErrorMessage(null);

    try {
      const cropped = await cropImageManual(photo.dataUrl, crop);
      setCutout({
        dataUrl: cropped.dataUrl,
        width: cropped.width,
        height: cropped.height,
        source: 'manual-crop',
      });
      setCropOpen(false);
      setActionFailed(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to crop selected image.',
      );
    } finally {
      setApplyingCrop(false);
    }
  };

  const handleSkipToCrop = () => {
    cancelInFlight();
    setProcessing(false);
    setCropOpen(true);
  };

  const handleRetry = () => {
    if (!photo) return;
    void runLocalCutout(photo);
  };

  const handleSaveFrame = async () => {
    if (!photo || savingFrame) return;
    const title = itemName.trim() || 'Photo frame';
    setErrorMessage(null);
    if (!onSaveFrameMemory) {
      onPlaceItem({
        roomId: LIVING_ROOM_ID,
        name: title,
        spot: 'wall',
        slotId: selectedFrameSlot,
        pngDataUrl: photo.dataUrl,
        isMemory: true,
      });
      setPhoto(null);
      clearCutoutState();
      return;
    }

    setSavingFrame(true);
    try {
      await onSaveFrameMemory({
        roomId: LIVING_ROOM_ID,
        slotId: selectedFrameSlot,
        title,
        photoDataUrl: photo.dataUrl,
      });
      if (!mountedRef.current) return;
      setPhoto(null);
      clearCutoutState();
    } catch (err) {
      if (!mountedRef.current) return;
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not save photo to frame.',
      );
    } finally {
      if (mountedRef.current) {
        setSavingFrame(false);
      }
    }
  };

  const handlePickShelfRoom = (roomId: string, roomLabel: string, usedCount: number) => {
    if (!cutout) return;
    if (usedCount >= SHELF_MAX_SLOTS) {
      setErrorMessage(t('memory.shelfFullError', { name: roomLabel }));
      return;
    }
    setErrorMessage(null);
    onPlaceItem({
      roomId,
      name: itemName.trim() || 'Shelf memory',
      spot: 'shelf',
      pngDataUrl: cutout.dataUrl,
      isMemory: true,
    });
  };

  const roomLabelMap = new Map(rooms.map((r) => [r.id, r.label]));
  const personalRooms = rooms.filter((r) => r.id !== LIVING_ROOM_ID);
  const busy = loadingPhoto || processing || savingFrame;

  const activeStep =
    memoryKind === 'frame' || (memoryKind === 'shelf' && cutout) ? 3 : photo ? 2 : 1;

  const frameOccupants: Record<FrameSlotId, PlacedRoomItem | undefined> = {
    frame_left: savedItems.find(
      (item) =>
        item.roomId === LIVING_ROOM_ID &&
        item.spot === 'wall' &&
        item.slotId === 'frame_left',
    ),
    frame_right: savedItems.find(
      (item) =>
        item.roomId === LIVING_ROOM_ID &&
        item.spot === 'wall' &&
        item.slotId === 'frame_right',
    ),
  };

  const selectedFrameOccupant = frameOccupants[selectedFrameSlot];
  const selectedFrameLocked =
    Boolean(selectedFrameOccupant) && selectedFrameOccupant?.canDelete === false;

  const kindBadgeLabel = (item: PlacedRoomItem): string => {
    if (item.spot === 'wall') return t('memory.kindFrame');
    if (item.spot === 'shelf') return t('memory.kindShelf');
    return item.spot;
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col p-3 gap-3 overflow-y-auto">
      {/* Header + Step Indicator */}
      <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-3 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-pixel-display text-[11px] text-[#1d1b18]">
            {t('memory.title')}
          </h2>
          <span className="font-pixel-display text-[9px] text-[#575045]">
            {activeStep}/3
          </span>
        </div>
        <div className="grid grid-cols-3 gap-[2px] bg-[#1d1b18] p-[2px]">
          {[
            { step: 1, label: t('memory.stepUpload') },
            { step: 2, label: t('memory.stepChoose') },
            { step: 3, label: t('memory.stepPlace') },
          ].map(({ step, label }) => {
            const active = activeStep === step;
            const done = activeStep > step;
            return (
              <div
                key={step}
                className={`py-1.5 text-center font-pixel-display text-[8px] truncate px-1 ${
                  active
                    ? 'bg-[#1d1b18] text-[#f6f2e8]'
                    : done
                      ? 'bg-[#d4deb3] text-[#1e2819]'
                      : 'bg-[#eae4d3] text-[#6b6356]'
                }`}
              >
                {label}
              </div>
            );
          })}
        </div>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="bg-[#b93524] text-white border-2 border-[#1d1b18] px-3 py-2 font-pixel-body text-lg leading-tight shrink-0"
        >
          {errorMessage}
        </div>
      ) : null}

      {!photo ? (
        <ItemPhotoDropzone
          disabled={busy}
          busy={loadingPhoto}
          onFileSelected={handleFileSelected}
          onEmptySelection={handleEmptySelection}
        />
      ) : cropOpen ? (
        <ItemCropCanvas
          photoDataUrl={photo.dataUrl}
          initialCrop={DEFAULT_CROP}
          applying={applyingCrop}
          onApplyCrop={handleApplyManualCrop}
          onCancel={() => setCropOpen(false)}
        />
      ) : (
        <div className="flex flex-col gap-3 shrink-0">
          {/* Compact selected photo card + Frame vs Shelf chooser */}
          <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-pixel-display text-[9px] text-[#1d1b18] truncate">
                {photo.originalName}
              </span>
              <span className="font-pixel-body text-base leading-none text-[#575045] shrink-0">
                {photo.width}x{photo.height}
              </span>
            </div>

            {memoryKind === null ? (
              <div className="bg-[#d4deb3] border-2 border-[#1d1b18] w-full max-h-[190px] overflow-hidden flex items-center justify-center p-2">
                <img
                  src={photo.dataUrl}
                  alt={photo.originalName}
                  className="max-h-[170px] w-auto max-w-full object-contain"
                />
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <span className="font-pixel-display text-[8px] text-[#575045]">
                {t('memory.chooseType')}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSelectFrameKind}
                  disabled={savingFrame}
                  aria-pressed={memoryKind === 'frame'}
                  className={`min-h-[54px] p-2 border-2 border-[#1d1b18] flex flex-col items-start justify-center gap-0.5 text-left cursor-pointer ${
                    memoryKind === 'frame'
                      ? 'bg-[#1d1b18] text-[#f6f2e8]'
                      : 'pixel-btn-surface text-[#1d1b18]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <PixelPosterIcon className="w-4 h-4 shrink-0" />
                    <span className="font-pixel-display text-[8px] leading-tight">
                      {t('memory.typeFrame')}
                    </span>
                  </div>
                  <span
                    className={`font-pixel-body text-sm leading-tight ${
                      memoryKind === 'frame' ? 'text-[#d5cdba]' : 'text-[#575045]'
                    }`}
                  >
                    {t('memory.typeFrameSub')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleSelectShelfKind}
                  disabled={savingFrame}
                  aria-pressed={memoryKind === 'shelf'}
                  className={`min-h-[54px] p-2 border-2 border-[#1d1b18] flex flex-col items-start justify-center gap-0.5 text-left cursor-pointer ${
                    memoryKind === 'shelf'
                      ? 'bg-[#1d1b18] text-[#f6f2e8]'
                      : 'pixel-btn-surface text-[#1d1b18]'
                  }`}
                >
                  <span className="font-pixel-display text-[8px] leading-tight">
                    {t('memory.typeShelf')}
                  </span>
                  <span
                    className={`font-pixel-body text-sm leading-tight ${
                      memoryKind === 'shelf' ? 'text-[#d5cdba]' : 'text-[#575045]'
                    }`}
                  >
                    {t('memory.typeShelfSub')}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-2">
              <input
                type="file"
                accept="image/*"
                disabled={busy}
                onClick={handleRetakeClick}
                onChange={handleRetakeChange}
                aria-label={t('memory.replaceAria')}
                className="min-w-0 w-full bg-white border-2 border-[#1d1b18] p-1 font-pixel-body text-base text-[#1d1b18] cursor-pointer disabled:cursor-not-allowed file:mr-2 file:min-h-[32px] file:px-2 file:border-2 file:border-[#1d1b18] file:bg-[#eae4d3] file:text-[#1d1b18] file:font-pixel-display file:text-[8px] file:cursor-pointer hover:file:bg-[#d4deb3]"
              />
              <button
                type="button"
                onClick={handleRemovePhoto}
                disabled={savingFrame}
                aria-label={t('memory.removeAria')}
                className="pixel-btn-surface min-h-[38px] min-w-[42px] flex items-center justify-center cursor-pointer"
              >
                <PixelTrashIcon className="w-4 h-4 text-[#1d1b18]" />
              </button>
            </div>
          </div>

          {/* Wall Frame Branch (real photo, no background removal) */}
          {memoryKind === 'frame' ? (
            <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-3 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-pixel-display text-[9px] text-[#1d1b18]">
                  {t('memory.framePreview')}
                </span>
                <span className="font-pixel-body text-base leading-none text-[#575045]">
                  {photo.width}x{photo.height}
                </span>
              </div>

              <div className="bg-[#5a3a24] border-2 border-[#1d1b18] p-2">
                <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2 flex items-center justify-center max-h-[220px] overflow-hidden">
                  <img
                    src={photo.dataUrl}
                    alt={itemName || photo.originalName}
                    className="max-h-[190px] w-auto max-w-full object-contain"
                  />
                </div>
              </div>

              <label className="block">
                <span className="font-pixel-display text-[8px] text-[#575045] block mb-1">
                  {t('memory.titleLabel')}
                </span>
                <input
                  type="text"
                  value={itemName}
                  onChange={(event) => setItemName(event.target.value)}
                  placeholder={t('memory.titlePlaceholderFrame')}
                  maxLength={48}
                  className="w-full bg-white border-2 border-[#1d1b18] px-2.5 py-1.5 font-pixel-body text-xl leading-none text-[#1d1b18] placeholder:text-[#8b8273]"
                />
              </label>

              <div>
                <span className="font-pixel-display text-[8px] text-[#575045] block mb-1">
                  {t('memory.chooseRoom')}
                </span>
                <div className="inline-flex items-center min-h-[34px] px-3 bg-[#1d1b18] text-[#f6f2e8] font-pixel-display text-[8px] uppercase">
                  {roomLabelMap.get(LIVING_ROOM_ID) ?? t('memory.livingRoom')}
                </div>
              </div>

              <div>
                <span className="font-pixel-display text-[8px] text-[#575045] block mb-1">
                  {t('memory.chooseFrame')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['frame_left', 'frame_right'] as const).map((slotId) => {
                    const occupant = frameOccupants[slotId];
                    const active = selectedFrameSlot === slotId;
                    const locked = Boolean(occupant) && occupant?.canDelete === false;
                    const slotLabel =
                      slotId === 'frame_left'
                        ? t('memory.frameLeft')
                        : t('memory.frameRight');

                    return (
                      <button
                        key={slotId}
                        type="button"
                        disabled={locked || savingFrame}
                        onClick={() => setSelectedFrameSlot(slotId)}
                        aria-pressed={active}
                        className={`min-h-[52px] p-2 border-2 border-[#1d1b18] flex flex-col items-start justify-center gap-0.5 text-left cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                          active
                            ? 'bg-[#1d1b18] text-[#f6f2e8]'
                            : 'pixel-btn-surface text-[#1d1b18]'
                        }`}
                      >
                        <span className="font-pixel-display text-[8px] leading-tight">
                          {slotLabel}
                        </span>
                        <span
                          className={`font-pixel-body text-sm leading-tight truncate max-w-full ${
                            active ? 'text-[#f4b41b]' : 'text-[#575045]'
                          }`}
                        >
                          {!occupant
                            ? t('memory.frameEmpty')
                            : locked
                              ? t('memory.frameLocked', {
                                  name: occupant.creatorName || 'Family',
                                })
                              : t('memory.frameReplace', { title: occupant.name })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={savingFrame || selectedFrameLocked}
                onClick={() => void handleSaveFrame()}
                className="pixel-btn-primary min-h-[46px] font-pixel-display text-[10px] tracking-wide cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {savingFrame ? t('memory.saving') : t('memory.placeFrame')}
              </button>
            </div>
          ) : null}

          {/* Shelf Branch (existing background removal, upright cutout on personal room shelf) */}
          {memoryKind === 'shelf' ? (
            <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-3 flex flex-col gap-3">
              {processing ? (
                <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel-display text-[8px] text-[#1d1b18] truncate">
                      {progress.label}
                    </span>
                    <button
                      type="button"
                      onClick={handleSkipToCrop}
                      className="pixel-btn-surface min-h-[30px] px-2.5 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shrink-0"
                    >
                      {t('memory.cropMode')}
                    </button>
                  </div>
                  <div className="w-full h-3 bg-white border-2 border-[#1d1b18] overflow-hidden">
                    <div
                      className="h-full bg-[#3f7a4c]"
                      style={{
                        width: `${progress.percent !== null ? progress.percent : 15}%`,
                      }}
                    />
                  </div>
                </div>
              ) : actionFailed ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="pixel-btn-primary min-h-[44px] font-pixel-display text-[10px] cursor-pointer"
                  >
                    {t('memory.retry')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCropOpen(true)}
                    className="pixel-btn-surface min-h-[44px] font-pixel-display text-[10px] text-[#1d1b18] cursor-pointer"
                  >
                    {t('memory.cropMode')}
                  </button>
                </div>
              ) : null}

              {cutout ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel-display text-[9px] text-[#1d1b18]">
                      {t('memory.cutoutPreview')} (
                      {cutout.source === 'manual-crop'
                        ? t('memory.cropMode')
                        : t('memory.autoMode')}
                      )
                    </span>
                    <span className="font-pixel-body text-base leading-none text-[#575045]">
                      {cutout.width}x{cutout.height}
                    </span>
                  </div>

                  <div className="border-2 border-[#1d1b18] min-h-[160px] max-h-[220px] p-3 flex items-center justify-center bg-[#f6f2e8] bg-[linear-gradient(45deg,#d5cdba_25%,transparent_25%),linear-gradient(-45deg,#d5cdba_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#d5cdba_75%),linear-gradient(-45deg,transparent_75%,#d5cdba_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0]">
                    <img
                      src={cutout.dataUrl}
                      alt={itemName || 'Cutout preview'}
                      className="max-h-[190px] w-auto max-w-full object-contain"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleSkipToCrop}
                      disabled={applyingCrop}
                      className="pixel-btn-surface min-h-[38px] font-pixel-display text-[8px] text-[#1d1b18] px-2 cursor-pointer"
                    >
                      {t('memory.manualCrop')}
                    </button>
                    <button
                      type="button"
                      onClick={handleRetry}
                      className="pixel-btn-surface min-h-[38px] font-pixel-display text-[8px] text-[#1d1b18] px-2 cursor-pointer"
                    >
                      {t('memory.retry')}
                    </button>
                  </div>

                  <label className="block">
                    <span className="font-pixel-display text-[8px] text-[#575045] block mb-1">
                      {t('memory.titleLabel')}
                    </span>
                    <input
                      type="text"
                      value={itemName}
                      onChange={(event) => setItemName(event.target.value)}
                      placeholder={t('memory.titlePlaceholderShelf')}
                      maxLength={48}
                      className="w-full bg-white border-2 border-[#1d1b18] px-2.5 py-1.5 font-pixel-body text-xl leading-none text-[#1d1b18] placeholder:text-[#8b8273]"
                    />
                  </label>

                  <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2">
                    <span className="font-pixel-display text-[8px] text-[#1d1b18]">
                      {t('memory.pickPersonalShelf')}
                    </span>
                    {personalRooms.length === 0 ? (
                      <p className="font-pixel-body text-lg text-[#575045] leading-snug">
                        {t('memory.noPersonalRooms')}
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5">
                        {personalRooms.map((room) => {
                          const used = savedItems.filter(
                            (item) => item.roomId === room.id && item.spot === 'shelf',
                          ).length;
                          const isFull = used >= SHELF_MAX_SLOTS;
                          return (
                            <button
                              key={room.id}
                              type="button"
                              onClick={() => handlePickShelfRoom(room.id, room.label, used)}
                              className={`min-h-[44px] px-2 py-1.5 border-2 border-[#1d1b18] flex items-center justify-between gap-1.5 cursor-pointer ${
                                isFull
                                  ? 'bg-[#d5cdba] text-[#575045]'
                                  : 'pixel-btn-surface text-[#1d1b18]'
                              }`}
                            >
                              <span className="font-pixel-display text-[8px] uppercase truncate">
                                {room.label}
                              </span>
                              <span
                                className={`px-1 py-0.5 font-pixel-display text-[7px] shrink-0 border border-[#1d1b18] ${
                                  isFull
                                    ? 'bg-[#b93524] text-white'
                                    : 'bg-white text-[#1d1b18]'
                                }`}
                              >
                                {isFull
                                  ? t('memory.shelfFullBadge')
                                  : t('memory.shelfSlots', { used })}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {/* Demo House Family Photo Album */}
      {isDemo ? (
        <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase">
              FAMILY ALBUM ({DEMO_ALBUM_ENTRIES.length})
            </span>
            <span className="bg-[#d4deb3] border border-[#1d1b18] px-1.5 py-0.5 font-pixel-display text-[7px] text-[#1e2819] uppercase">
              BUILT-IN DEMO
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {DEMO_ALBUM_ENTRIES.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setSelectedAlbumEntry(entry)}
                className="bg-white border-2 border-[#1d1b18] p-1.5 flex flex-col gap-1.5 text-left cursor-pointer hover:bg-[#eae4d3] transition-colors"
              >
                <div className="w-full aspect-[4/3] border border-[#1d1b18] bg-[#eae4d3] overflow-hidden">
                  <img
                    src={entry.imageUrl}
                    alt={entry.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-pixel-display text-[6px] text-[#575045] uppercase truncate">
                    {entry.creatorName} · {getSarvamLanguageName(entry.languageCode) ?? entry.themeLabel}
                  </span>
                  <span className="font-pixel-body text-base leading-tight text-[#1d1b18] truncate">
                    {entry.title}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Saved Memories & Kept Floor Items List */}
      {savedItems.length > 0 ? (
        <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2 shrink-0">
          <div className="flex items-center justify-between">
            <span className="font-pixel-display text-[9px] text-[#1d1b18]">
              {t('memory.savedListTitle', { count: savedItems.length })}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            {savedItems.map((item) => (
              <div
                key={item.id}
                className="bg-white border-2 border-[#1d1b18] p-1.5 flex items-center gap-2"
              >
                <div className="w-10 h-10 shrink-0 border border-[#1d1b18] flex items-center justify-center bg-[#f6f2e8] bg-[linear-gradient(45deg,#d5cdba_25%,transparent_25%),linear-gradient(-45deg,#d5cdba_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#d5cdba_75%),linear-gradient(-45deg,transparent_75%,#d5cdba_75%)] bg-[length:8px_8px] bg-[position:0_0,0_4px,4px_-4px,-4px_0]">
                  <img
                    src={item.pngDataUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-pixel-body text-lg leading-none text-[#1d1b18] truncate">
                    {item.name}
                  </div>
                  <div className="font-pixel-display text-[7px] text-[#575045] uppercase mt-1 truncate">
                    {roomLabelMap.get(item.roomId) ?? item.roomId} · {kindBadgeLabel(item)}
                    {getSarvamLanguageName(item.story?.languageCode)
                      ? ` · ${getSarvamLanguageName(item.story?.languageCode)}`
                      : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenRoom(item.roomId, item.id)}
                  className="pixel-btn-surface min-h-[32px] px-2 font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer shrink-0"
                >
                  {t('memory.view')}
                </button>
                {item.canDelete !== false ? (
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label={`Delete ${item.name}`}
                    className="bg-[#b93524] text-white border-2 border-[#1d1b18] min-h-[32px] px-2 font-pixel-display text-[7px] cursor-pointer shrink-0"
                  >
                    {t('memory.delete')}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {selectedAlbumEntry ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedAlbumEntry.title}
          onClick={() => setSelectedAlbumEntry(null)}
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-[380px] bg-[#f6f2e8] border-2 border-[#1d1b18] shadow-[4px_4px_0_#1d1b18] p-3 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#1d1b18] pb-1.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-pixel-display text-[7px] text-[#575045] uppercase">
                    {selectedAlbumEntry.themeLabel} · {selectedAlbumEntry.creatorName}
                  </span>
                  <span
                    lang={selectedAlbumEntry.languageCode}
                    className="bg-[#d4deb3] border border-[#1d1b18] px-1.5 py-0.5 font-pixel-body text-sm leading-none text-[#1e2819] antialiased"
                  >
                    {formatSarvamLanguageBadge(selectedAlbumEntry.languageCode)}
                  </span>
                </div>
                <h3 className="font-pixel-display text-[10px] text-[#1d1b18] uppercase truncate mt-1">
                  {selectedAlbumEntry.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAlbumEntry(null)}
                aria-label="Close album memory"
                className="pixel-btn-surface min-h-[28px] min-w-[28px] flex items-center justify-center border border-[#1d1b18] text-[#1d1b18] cursor-pointer shrink-0"
              >
                <PixelCloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="bg-[#5a3a24] border-2 border-[#1d1b18] p-1.5">
              <div className="bg-[#eae4d3] border border-[#1d1b18] aspect-[4/3] overflow-hidden">
                <img
                  src={selectedAlbumEntry.imageUrl}
                  alt={selectedAlbumEntry.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <p
              lang={selectedAlbumEntry.languageCode}
              className="bg-white border border-[#1d1b18] p-2 font-pixel-body text-lg leading-snug text-[#1d1b18] antialiased"
            >
              {selectedAlbumEntry.caption}
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedAlbumEntry(null)}
                className="pixel-btn-surface min-h-[34px] px-3 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
              >
                {t('common.back')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetRoom = selectedAlbumEntry.targetRoomId;
                  const targetItem = selectedAlbumEntry.targetItemId;
                  setSelectedAlbumEntry(null);
                  onOpenRoom(targetRoom, targetItem);
                }}
                className="pixel-btn-primary min-h-[34px] px-3 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
              >
                {t('memory.view')} IN ROOM
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
