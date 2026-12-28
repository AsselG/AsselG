'use client';
import { useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus, X } from 'lucide-react';

const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIDE = 1600;
const SHRINK_OVER = 1_000_000; // bytes

/** Draws the picture smaller as JPEG (upright, without metadata). Null when the browser cannot. */
async function shrink(file: File): Promise<File | null> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : null;
  } catch { return null; }
}

/** File field for the invitation picture: preview, type check before sending, big photos made smaller. */
export default function ImagePicker({ id, label, help, onlyPictures, removeLabel }: { id: string; label: string; help: string; onlyPictures: string; removeLabel: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState(false);

  function clear() {
    if (input.current) input.current.value = '';
    setPreview(null);
  }

  async function picked(e: ChangeEvent<HTMLInputElement>) {
    const el = e.currentTarget;
    let file = el.files?.[0];
    if (!file) return clear();
    // Phones may report HEIC or nothing; anything that is not an image is refused here, the server checks the bytes again.
    if (!file.type.startsWith('image/')) { setError(true); return clear(); }
    setError(false);
    // Every JPEG is redrawn, not only big ones: phones store many photos sideways with a "turn me" note that cleaning removes.
    if (!OK_TYPES.includes(file.type) || file.type === 'image/jpeg' || file.size > SHRINK_OVER) {
      const small = await shrink(file);
      if (small && typeof DataTransfer !== 'undefined') {
        const dt = new DataTransfer(); dt.items.add(small); el.files = dt.files; file = small;
      } else if (!OK_TYPES.includes(file.type)) { setError(true); return clear(); }
    }
    setPreview(URL.createObjectURL(file));
  }

  return (
    <div className="field image-picker">
      <label htmlFor={id}>{label}</label>
      {preview && (
        <div className="image-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="" />
          <button type="button" className="image-clear" onClick={clear} aria-label={removeLabel}><X size={16} aria-hidden /></button>
        </div>
      )}
      <label className="image-drop" htmlFor={id} aria-hidden={!!preview} hidden={!!preview}><ImagePlus size={22} aria-hidden /><span>{label}</span></label>
      <input ref={input} id={id} name="image" type="file" accept="image/*" className="image-input" onChange={picked} />
      {error && <p className="alert danger" role="alert" data-testid="image-error">{onlyPictures}</p>}
      <span className="help">{help}</span>
    </div>
  );
}
