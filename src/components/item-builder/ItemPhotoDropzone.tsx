import React, { useState } from 'react';
import { PixelCameraIcon } from '../pixel/PixelIcons';

interface ItemPhotoDropzoneProps {
  disabled?: boolean;
  busy?: boolean;
  onFileSelected: (file: File) => void;
  onEmptySelection: () => void;
}

export const ItemPhotoDropzone: React.FC<ItemPhotoDropzoneProps> = ({
  disabled = false,
  busy = false,
  onFileSelected,
  onEmptySelection,
}) => {
  const [dragActive, setDragActive] = useState(false);

  const handleInputClick = (event: React.MouseEvent<HTMLInputElement>) => {
    event.currentTarget.value = '';
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      onEmptySelection();
      return;
    }
    onFileSelected(file);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!disabled) {
      setDragActive(true);
    }
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    if (disabled) return;

    const file = event.dataTransfer.files?.[0];
    if (!file) {
      onEmptySelection();
      return;
    }
    onFileSelected(file);
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex-1 min-h-[240px] border-2 border-dashed p-5 flex flex-col items-center justify-center gap-4 text-center transition-colors ${
        dragActive
          ? 'bg-[#eae4d3] border-[#b93524]'
          : 'bg-[#d4deb3] border-[#1e2819]'
      } ${disabled ? 'opacity-70' : ''}`}
    >
      <div className="flex flex-col items-center gap-2">
        <PixelCameraIcon className="w-9 h-9 text-[#1e2819]" />
        <span className="font-pixel-display text-[10px] text-[#1e2819]">
          {busy ? 'LOADING PHOTO...' : dragActive ? 'DROP PHOTO HERE' : 'ADD ITEM PHOTO'}
        </span>
        <span className="font-pixel-body text-xl leading-tight text-[#3f4a37]">
          Pick a photo, drag and drop it here, or paste from clipboard.
        </span>
      </div>

      {/* Directly visible native file input: no label, sr-only, or opacity-0 overlay */}
      <input
        type="file"
        accept="image/*"
        disabled={disabled}
        onClick={handleInputClick}
        onChange={handleInputChange}
        aria-label="Choose item photo"
        className="w-full max-w-[300px] bg-[#f6f2e8] border-2 border-[#1d1b18] p-1.5 font-pixel-body text-lg text-[#1d1b18] cursor-pointer disabled:cursor-not-allowed file:mr-3 file:min-h-[38px] file:px-3 file:py-1 file:border-2 file:border-[#1d1b18] file:bg-[#b93524] file:text-white file:font-pixel-display file:text-[9px] file:cursor-pointer hover:file:bg-[#9f2a1b] disabled:file:bg-[#d5cdba] disabled:file:text-[#6b6356]"
      />

      <span className="font-pixel-body text-base leading-none text-[#4c5544]">
        JPEG, PNG, or WebP recommended
      </span>
    </div>
  );
};
