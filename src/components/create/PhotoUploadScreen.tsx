import React, { useRef, useState } from 'react';
import { PetPhoto, PhotoAngle } from '../../types/pet';
import { resizePhotoForPixelPet } from '../../utils/imageResize';
import { PixelCameraIcon, PixelTrashIcon } from '../pixel/PixelIcons';

interface PhotoUploadScreenProps {
  photos: Partial<Record<PhotoAngle, PetPhoto>>;
  onSetPhoto: (angle: PhotoAngle, photo: PetPhoto) => void;
  onRemovePhoto: (angle: PhotoAngle) => void;
  onNext: () => void;
}

const PHOTO_SLOTS: { angle: PhotoAngle; label: string; required: boolean }[] = [
  { angle: 'front', label: 'FRONT', required: true },
  { angle: 'side', label: 'SIDE', required: true },
  { angle: 'back', label: 'BACK', required: true },
  { angle: 'extra', label: 'EXTRA / TOP', required: false },
];

export const PhotoUploadScreen: React.FC<PhotoUploadScreenProps> = ({
  photos,
  onSetPhoto,
  onRemovePhoto,
  onNext,
}) => {
  const [processingAngle, setProcessingAngle] = useState<PhotoAngle | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inputRefs = useRef<Partial<Record<PhotoAngle, HTMLInputElement | null>>>({});

  const uploadedCount = PHOTO_SLOTS.filter((slot) => Boolean(photos[slot.angle])).length;
  const canProceed = uploadedCount >= 3;

  const handleFileChange = async (
    angle: PhotoAngle,
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setProcessingAngle(angle);

    try {
      const resized = await resizePhotoForPixelPet(file, 384);
      onSetPhoto(angle, {
        angle,
        dataUrl: resized.dataUrl,
        width: resized.width,
        height: resized.height,
        originalName: file.name,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to process selected photo.',
      );
    } finally {
      setProcessingAngle(null);
    }
  };

  const triggerPicker = (angle: PhotoAngle) => {
    inputRefs.current[angle]?.click();
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col p-3 gap-3 overflow-y-auto">
      <div className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-pixel-display text-[11px] text-[#1d1b18]">
            STEP 1: PET PHOTOS
          </h2>
          <span className="font-pixel-display text-[10px] text-[#1d1b18]">
            {uploadedCount}/4 (MIN 3)
          </span>
        </div>
        <p className="font-pixel-body text-xl leading-tight text-[#575045] mt-1">
          Add 3 to 4 real photos (JPEG, PNG, WebP). Resized to max 384x384 px locally; never stored raw.
        </p>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="bg-[#b93524] text-white border-2 border-[#1d1b18] px-3 py-2 font-pixel-body text-lg leading-tight"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 flex-1 min-h-0">
        {PHOTO_SLOTS.map((slot) => {
          const photo = photos[slot.angle];
          const isProcessing = processingAngle === slot.angle;

          return (
            <div
              key={slot.angle}
              className="bg-[#f6f2e8] border-2 border-[#1d1b18] p-2 flex flex-col justify-between gap-2"
            >
              <input
                ref={(el) => {
                  inputRefs.current[slot.angle] = el;
                }}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleFileChange(slot.angle, e)}
                className="hidden"
                aria-label={`Upload ${slot.label} photo`}
              />

              <div className="flex items-center justify-between gap-1">
                <span className="font-pixel-display text-[9px] text-[#1d1b18] truncate">
                  {slot.label}
                </span>
                <span className="font-pixel-body text-base leading-none text-[#575045]">
                  {slot.required ? 'REQ' : 'OPT'}
                </span>
              </div>

              {photo ? (
                <div className="flex-1 flex flex-col gap-2">
                  <div className="bg-[#d4deb3] border-2 border-[#1d1b18] aspect-square w-full overflow-hidden flex items-center justify-center">
                    <img
                      src={photo.dataUrl}
                      alt={`${slot.label} view`}
                      className="pixel-img w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[#575045] font-pixel-body text-base leading-none">
                    <span>
                      {photo.width}x{photo.height}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => triggerPicker(slot.angle)}
                      disabled={isProcessing}
                      className="pixel-btn-surface min-h-[38px] font-pixel-display text-[8px] px-1 cursor-pointer"
                    >
                      RETAKE
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemovePhoto(slot.angle)}
                      disabled={isProcessing}
                      aria-label={`Remove ${slot.label} photo`}
                      className="pixel-btn-surface min-h-[38px] flex items-center justify-center cursor-pointer"
                    >
                      <PixelTrashIcon className="w-3.5 h-3.5 text-[#1d1b18]" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => triggerPicker(slot.angle)}
                  disabled={isProcessing}
                  className="flex-1 min-h-[120px] bg-[#d4deb3] border-2 border-dashed border-[#1e2819] flex flex-col items-center justify-center gap-2 p-2 cursor-pointer hover:bg-[#dfe7c5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
                >
                  <PixelCameraIcon className="w-6 h-6 text-[#1e2819]" />
                  <span className="font-pixel-display text-[9px] text-[#1e2819]">
                    {isProcessing ? 'RESIZING...' : 'ADD PHOTO'}
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="pt-1 shrink-0">
        <button
          type="button"
          disabled={!canProceed}
          onClick={onNext}
          className="pixel-btn-primary w-full min-h-[48px] px-4 py-3 font-pixel-display text-xs tracking-wide cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1b18]"
        >
          NEXT: SHOW BEHAVIOR
        </button>
      </div>
    </div>
  );
};
