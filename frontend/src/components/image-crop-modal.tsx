'use client';

import { useState, useCallback } from 'react';
import Cropper from 'react-easy-crop';
import type { Area } from 'react-easy-crop';
import { Sheet } from '@/components/nativo/sheet';

interface ImageCropModalProps {
  imageSrc: string;
  aspect?: number;
  onCancel: () => void;
  onSave: (file: File) => void;
}

async function getCroppedFile(imageSrc: string, pixelCrop: Area): Promise<File> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = imageSrc;
  await new Promise<void>((res) => { image.onload = () => res(); });

  const canvas = document.createElement('canvas');
  canvas.width = pixelCrop.width;
  canvas.height = pixelCrop.height;
  const ctx = canvas.getContext('2d')!;

  ctx.drawImage(
    image,
    pixelCrop.x, pixelCrop.y,
    pixelCrop.width, pixelCrop.height,
    0, 0,
    pixelCrop.width, pixelCrop.height,
  );

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        resolve(new File([blob], `imagen-${Date.now()}.jpg`, { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.92,
    );
  });
}

/** Recorte de imagen en una hoja nativa: "Cancelar" a la izquierda y ✓ para guardar. */
export default function ImageCropModal({
  imageSrc,
  aspect = 4 / 3,
  onCancel,
  onSave,
}: ImageCropModalProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedArea, setCroppedArea] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);

  const onCropComplete = useCallback((_: Area, croppedAreaPixels: Area) => {
    setCroppedArea(croppedAreaPixels);
  }, []);

  const handleSave = async () => {
    if (!croppedArea) return;
    setSaving(true);
    const file = await getCroppedFile(imageSrc, croppedArea);
    onSave(file);
    setSaving(false);
  };

  return (
    <Sheet
      open
      onClose={onCancel}
      title="Recortar"
      size="md"
      onConfirm={handleSave}
      confirmLabel="Guardar"
      confirmDisabled={!croppedArea}
      confirmLoading={saving}
    >
      <div className="relative overflow-hidden rounded-[26px] bg-black" style={{ height: 300 }}>
        <Cropper
          image={imageSrc}
          crop={crop}
          zoom={zoom}
          aspect={aspect}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={onCropComplete}
        />
      </div>
      <div className="mt-3 flex items-center gap-3 rounded-[26px] bg-surface px-4 py-3.5">
        <span aria-hidden="true" className="text-[13px] text-label-2">−</span>
        <input
          type="range"
          min={1}
          max={3}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          aria-label="Zoom"
          className="w-full cursor-pointer"
          style={{ accentColor: 'var(--tint)' }}
        />
        <span aria-hidden="true" className="text-[17px] text-label-2">+</span>
      </div>
    </Sheet>
  );
}
