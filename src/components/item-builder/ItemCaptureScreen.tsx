import React, { useCallback, useEffect, useRef, useState } from 'react';
import { requestItemCutout } from '../../services/itemService';
import {
  CropRect,
  CutoutPreviewImage,
  ITEM_SPOTS,
  ItemSpot,
  PendingItemPlacement,
  PlacedRoomItem,
} from '../../types/itemCapture';
import {
  applyPolygonCutout,
  box2dToCropRect,
  cropImageManual,
} from '../../utils/itemMask';
import { PixelTrashIcon } from '../pixel/PixelIcons';
import { ItemCropCanvas } from './ItemCropCanvas';
import { ItemPhotoDropzone } from './ItemPhotoDropzone';
import { LoadedItemPhoto, loadItemPhotoFile } from './loadPhotoFile';

export interface BuildRoomOption {
  id: string;
  label: string;
}

interface ItemCaptureScreenProps {
  rooms: BuildRoomOption[];
  savedItems: PlacedRoomItem[];
  onPlaceItem: (placement: PendingItemPlacement) => void;
  onOpenRoom: (roomId: string) => void;
  onDeleteItem: (id: string) => void;
}

const DEFAULT_CROP: CropRect = { x: 0.12, y: 0.12, width: 0.76, height: 0.76 };

export const ItemCaptureScreen: React.FC<ItemCaptureScreenProps> = ({
  rooms,
  savedItems,
  onPlaceItem,
  onOpenRoom,
  onDeleteItem,
}) => {
  const [photo, setPhoto] = useState<LoadedItemPhoto | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [applyingCrop, setApplyingCrop] = useState(false);

  const [itemName, setItemName] = useState('');
  const [spot, setSpot] = useState<ItemSpot>('floor');
  const [detectedBox, setDetectedBox] = useState<[number, number, number, number] | null>(null);
  const [cutout, setCutout] = useState<CutoutPreviewImage | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [roomPickerOpen, setRoomPickerOpen] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [cutoutFailed, setCutoutFailed] = useState(false);

  const cutoutAbortRef = useRef<AbortController | null>(null);

  const cancelInFlightCutout = useCallback(() => {
    if (cutoutAbortRef.current) {
      cutoutAbortRef.current.abort();
      cutoutAbortRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cancelInFlightCutout();
  }, [cancelInFlightCutout]);

  const clearDetection = useCallback(() => {
    cancelInFlightCutout();
    setItemName('');
    setSpot('floor');
    setDetectedBox(null);
    setCutout(null);
    setCropOpen(false);
    setRoomPickerOpen(false);
    setErrorMessage(null);
    setNoticeMessage(null);
    setCutoutFailed(false);
  }, [cancelInFlightCutout]);

  const runCutout = useCallback(
    async (targetPhoto: LoadedItemPhoto) => {
      cancelInFlightCutout();
      const controller = new AbortController();
      cutoutAbortRef.current = controller;

      setDetecting(true);
      setErrorMessage(null);
      setNoticeMessage(null);
      setCutout(null);
      setCropOpen(false);
      setRoomPickerOpen(false);
      setCutoutFailed(false);

      try {
        const result = await requestItemCutout(
          targetPhoto.dataUrl,
          targetPhoto.originalName,
          controller.signal,
        );
        if (controller.signal.aborted) return;

        setItemName(result.itemName);
        setSpot(result.spot);
        setDetectedBox(result.box2d);

        if (!result.polygon) {
          const reason =
            result.maskError || 'Outline polygon was missing from the response.';
          console.warn('[item-cutout] fallback to manual crop:', reason);
          setNoticeMessage(`${reason} Crop manually or retry.`);
          setCutoutFailed(true);
          return;
        }

        try {
          const clipped = await applyPolygonCutout(targetPhoto.dataUrl, result.polygon);
          if (controller.signal.aborted) return;
          setCutout({
            dataUrl: clipped.dataUrl,
            width: clipped.width,
            height: clipped.height,
            source: 'polygon',
          });
        } catch (clipErr) {
          if (controller.signal.aborted) return;
          const reason =
            clipErr instanceof Error
              ? clipErr.message
              : 'Could not clip the image with the returned outline.';
          console.warn('[item-cutout] fallback to manual crop:', reason);
          setNoticeMessage(`${reason} Crop manually or retry.`);
          setCutoutFailed(true);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const reason =
          err instanceof Error ? err.message : 'Item detection request failed.';
        console.warn('[item-cutout] request failed:', reason);
        setErrorMessage(reason);
        setCutoutFailed(true);
      } finally {
        if (cutoutAbortRef.current === controller) {
          cutoutAbortRef.current = null;
          setDetecting(false);
        }
      }
    },
    [cancelInFlightCutout],
  );

  const handleEmptySelection = useCallback(() => {
    console.warn('[item-upload] no file received');
    setErrorMessage('No photo was received. Try selecting a JPEG, PNG, or WebP file.');
  }, []);

  const handleFileSelected = useCallback(
    async (file: File) => {
      clearDetection();
      setLoadingPhoto(true);
      try {
        const loaded = await loadItemPhotoFile(file);
        setPhoto(loaded);
        setLoadingPhoto(false);
        // Automatically run cutout right after upload
        void runCutout(loaded);
      } catch (err) {
        const reason =
          err instanceof Error ? err.message : 'Unable to load the selected photo.';
        console.warn('[item-upload] failed:', reason);
        setErrorMessage(reason);
        setLoadingPhoto(false);
      }
    },
    [clearDetection, runCutout],
  );

  // Allow Ctrl+V / clipboard paste while BUILD is open
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (loadingPhoto || detecting) return;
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
  }, [detecting, handleFileSelected, loadingPhoto]);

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
    clearDetection();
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
      if (!itemName) {
        setItemName('Room item');
      }
      setCropOpen(false);
      setNoticeMessage(null);
      setCutoutFailed(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to crop selected image.',
      );
    } finally {
      setApplyingCrop(false);
    }
  };

  const handleSkipToCrop = () => {
    cancelInFlightCutout();
    setDetecting(false);
    setCropOpen(true);
  };

  const handlePickRoom = (roomId: string) => {
    if (!cutout) return;
    setRoomPickerOpen(false);
    onPlaceItem({
      roomId,
      name: itemName.trim() || 'Room item',
      spot,
      pngDataUrl: cutout.dataUrl,
    });
  };

  const roomLabelMap = new Map(rooms.map((r) => [r.id, r.label]));
  const busy = loadingPhoto || detecting;
  const activeStep = cutout ? 3 : photo ? 2 : 1;
  const initialCropRect = detectedBox ? box2dToCropRect(detectedBox) : DEFAULT_CROP;

  return (
    <div className="flex-1 min-h-0 flex flex-col p-3 gap-3 overflow-y-auto">
      {/* Header + Step Indicator */}
      <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-3 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-pixel-display text-[11px] text-[#1d1b18]">
            ITEM CAPTURE
          </h2>
          <span className="font-pixel-display text-[9px] text-[#575045]">
            STEP {activeStep}/3
          </span>
        </div>
        <div className="grid grid-cols-3 gap-[2px] bg-[#1d1b18] p-[2px]">
          {[
            { step: 1, label: '1. PHOTO' },
            { step: 2, label: '2. CUT OUT' },
            { step: 3, label: '3. PLACE' },
          ].map(({ step, label }) => {
            const active = activeStep === step;
            const done = activeStep > step;
            return (
              <div
                key={step}
                className={`py-1.5 text-center font-pixel-display text-[8px] ${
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

      {noticeMessage ? (
        <div
          role="status"
          className="bg-[#f4b41b] text-[#1d1b18] border-2 border-[#1d1b18] px-3 py-2 font-pixel-body text-lg leading-tight shrink-0"
        >
          {noticeMessage}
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
          initialCrop={initialCropRect}
          applying={applyingCrop}
          onApplyCrop={handleApplyManualCrop}
          onCancel={cutout ? () => setCropOpen(false) : undefined}
        />
      ) : (
        <div className="flex flex-col gap-3 shrink-0">
          {/* Source / Status Card */}
          <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-pixel-display text-[9px] text-[#1d1b18] truncate">
                {photo.originalName}
              </span>
              <span className="font-pixel-body text-base leading-none text-[#575045] shrink-0">
                {photo.width}x{photo.height}
              </span>
            </div>

            {!cutout ? (
              <div className="bg-[#d4deb3] border-2 border-[#1d1b18] w-full max-h-[260px] overflow-hidden flex items-center justify-center p-2">
                <img
                  src={photo.dataUrl}
                  alt="Selected item"
                  className="max-h-[240px] w-auto max-w-full object-contain"
                />
              </div>
            ) : null}

            {detecting ? (
              <div className="bg-[#eae4d3] border-2 border-[#1d1b18] px-3 py-2 flex items-center justify-between gap-2">
                <span className="font-pixel-display text-[9px] text-[#1d1b18]">
                  CUTTING OUT (MAX 30S)...
                </span>
                <button
                  type="button"
                  onClick={handleSkipToCrop}
                  className="pixel-btn-surface min-h-[32px] px-2.5 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shrink-0"
                >
                  CROP
                </button>
              </div>
            ) : cutoutFailed ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void runCutout(photo)}
                  className="pixel-btn-primary min-h-[44px] font-pixel-display text-[10px] cursor-pointer"
                >
                  RETRY
                </button>
                <button
                  type="button"
                  onClick={() => setCropOpen(true)}
                  className="pixel-btn-surface min-h-[44px] font-pixel-display text-[10px] text-[#1d1b18] cursor-pointer"
                >
                  CROP
                </button>
              </div>
            ) : null}

            <input
              type="file"
              accept="image/*"
              disabled={busy}
              onClick={handleRetakeClick}
              onChange={handleRetakeChange}
              aria-label="Replace item photo"
              className="w-full bg-white border-2 border-[#1d1b18] p-1 font-pixel-body text-base text-[#1d1b18] cursor-pointer disabled:cursor-not-allowed file:mr-2.5 file:min-h-[34px] file:px-2.5 file:border-2 file:border-[#1d1b18] file:bg-[#eae4d3] file:text-[#1d1b18] file:font-pixel-display file:text-[8px] file:cursor-pointer hover:file:bg-[#d4deb3]"
            />

            <div className="grid grid-cols-[1fr_auto] gap-2">
              <button
                type="button"
                onClick={handleSkipToCrop}
                disabled={applyingCrop}
                className="pixel-btn-surface min-h-[38px] font-pixel-display text-[9px] text-[#1d1b18] px-3 cursor-pointer whitespace-nowrap"
              >
                MANUAL CROP
              </button>
              <button
                type="button"
                onClick={handleRemovePhoto}
                aria-label="Remove item photo"
                className="pixel-btn-surface min-h-[38px] min-w-[42px] flex items-center justify-center cursor-pointer"
              >
                <PixelTrashIcon className="w-4 h-4 text-[#1d1b18]" />
              </button>
            </div>
          </div>

          {/* Transparent Cutout Preview + PLACE Flow */}
          {cutout ? (
            <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-3 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-pixel-display text-[9px] text-[#1d1b18]">
                  PNG PREVIEW ({cutout.source === 'polygon' ? 'AUTO' : 'CROP'})
                </span>
                <span className="font-pixel-body text-base leading-none text-[#575045]">
                  {cutout.width}x{cutout.height}
                </span>
              </div>

              <div className="border-2 border-[#1d1b18] min-h-[180px] max-h-[260px] p-3 flex items-center justify-center bg-[#f6f2e8] bg-[linear-gradient(45deg,#d5cdba_25%,transparent_25%),linear-gradient(-45deg,#d5cdba_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#d5cdba_75%),linear-gradient(-45deg,transparent_75%,#d5cdba_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0]">
                <img
                  src={cutout.dataUrl}
                  alt={itemName || 'Cutout preview'}
                  className="max-h-[230px] w-auto max-w-full object-contain"
                />
              </div>

              <div className="flex flex-col gap-2">
                <div>
                  <span className="font-pixel-display text-[8px] text-[#575045] block mb-1">
                    ITEM NAME
                  </span>
                  <div className="bg-white border-2 border-[#1d1b18] px-2.5 py-1.5 font-pixel-body text-xl leading-none text-[#1d1b18]">
                    {itemName || 'Room item'}
                  </div>
                </div>

                <div>
                  <span className="font-pixel-display text-[8px] text-[#575045] block mb-1">
                    SPOT ({spot === 'wall' ? 'BACK WALL' : 'TAP FLOOR'})
                  </span>
                  <div className="grid grid-cols-4 gap-[2px] bg-[#1d1b18] p-[2px]">
                    {ITEM_SPOTS.map((option) => {
                      const active = spot === option;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setSpot(option)}
                          aria-pressed={active}
                          className={`min-h-[36px] font-pixel-display text-[8px] uppercase cursor-pointer ${
                            active
                              ? 'bg-[#1d1b18] text-[#f6f2e8]'
                              : 'bg-[#d5cdba] text-[#575045] hover:bg-[#eae4d3]'
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-[1fr_auto] gap-2">
                <button
                  type="button"
                  onClick={() => setRoomPickerOpen((prev) => !prev)}
                  className="pixel-btn-primary min-h-[46px] font-pixel-display text-[10px] tracking-wide cursor-pointer"
                >
                  {roomPickerOpen ? 'CLOSE ROOMS' : 'PLACE'}
                </button>
                <button
                  type="button"
                  onClick={() => void runCutout(photo)}
                  className="pixel-btn-surface min-h-[46px] px-3 font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer"
                >
                  RETRY
                </button>
              </div>

              {roomPickerOpen ? (
                <div className="bg-[#eae4d3] border-2 border-[#1d1b18] p-2 flex flex-col gap-2">
                  <span className="font-pixel-display text-[8px] text-[#1d1b18]">
                    {spot === 'wall'
                      ? 'PICK A ROOM (MOUNTS ON BACK WALL)'
                      : 'PICK A ROOM (THEN TAP FLOOR)'}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {rooms.map((room) => (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => handlePickRoom(room.id)}
                        className="pixel-btn-surface min-h-[38px] px-2 font-pixel-display text-[8px] text-[#1d1b18] uppercase cursor-pointer"
                      >
                        {room.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {/* Minimal Saved Items List (IndexedDB) */}
      {savedItems.length > 0 ? (
        <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2.5 flex flex-col gap-2 shrink-0">
          <div className="flex items-center justify-between">
            <span className="font-pixel-display text-[9px] text-[#1d1b18]">
              SAVED ITEMS ({savedItems.length})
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
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-pixel-body text-lg leading-none text-[#1d1b18] truncate">
                    {item.name}
                  </div>
                  <div className="font-pixel-display text-[7px] text-[#575045] uppercase mt-1 truncate">
                    {roomLabelMap.get(item.roomId) ?? item.roomId} · {item.spot}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenRoom(item.roomId)}
                  className="pixel-btn-surface min-h-[32px] px-2 font-pixel-display text-[7px] text-[#1d1b18] cursor-pointer shrink-0"
                >
                  VIEW
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  aria-label={`Delete ${item.name}`}
                  className="bg-[#b93524] text-white border-2 border-[#1d1b18] min-h-[32px] px-2 font-pixel-display text-[7px] cursor-pointer shrink-0"
                >
                  DEL
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};
