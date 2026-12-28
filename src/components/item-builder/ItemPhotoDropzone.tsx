import React, { useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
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
  const { t } = useI18n();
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
      className={`border-2 p-3 flex flex-col gap-2.5 shrink-0 transition-colors ${
        dragActive
          ? 'bg-[#eae4d3] border-[#b93524]'
          : 'bg-[#f6f2e8] border-[#1d1b18]'
      } ${disabled ? 'opacity-70' : ''}`}
    >
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 bg-[#d4deb3] border-2 border-[#1d1b18] flex items-center justify-center shrink-0">
          <PixelCameraIcon className="w-5 h-5 text-[#1d1b18]" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-pixel-display text-[9px] text-[#1d1b18]">
            {busy
              ? t('memory.uploadLoading')
              : dragActive
                ? t('memory.uploadDrop')
                : t('memory.uploadTitle')}
          </div>
          <p className="font-pixel-body text-lg leading-tight text-[#575045] mt-0.5">
            {t('memory.uploadSubtitle')}
          </p>
        </div>
      </div>

      {/* Directly visible native file input: compact upload card */}
      <input
        type="file"
        accept="image/*"
        disabled={disabled}
        onClick={handleInputClick}
        onChange={handleInputChange}
        aria-label={t('memory.uploadAria')}
        className="w-full bg-white border-2 border-[#1d1b18] p-1 font-pixel-body text-base text-[#1d1b18] cursor-pointer disabled:cursor-not-allowed file:mr-2.5 file:min-h-[34px] file:px-3 file:py-1 file:border-2 file:border-[#1d1b18] file:bg-[#b93524] file:text-white file:font-pixel-display file:text-[8px] file:cursor-pointer hover:file:bg-[#9f2a1b] disabled:file:bg-[#d5cdba] disabled:file:text-[#6b6356]"
      />
    </div>
  );
};
