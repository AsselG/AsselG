'use client';
import { useEffect, useState } from 'react';
import { Copy, Share2 } from 'lucide-react';

/** Native share sheet where the phone has one (any app the family uses), plus copy. */
export default function ShareButtons({ title, text, url, labels }: { title: string; text: string; url: string; labels: { share: string; copy: string; copied: string } }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false); // known only in the browser: decide after hydration
  useEffect(() => setCanShare('share' in navigator), []);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the text box stays selectable */ }
  }
  return (
    <div className="row share-buttons">
      {canShare && (
        <button type="button" className="btn" data-testid="party-share-native" onClick={() => navigator.share({ title, text, url }).catch(() => {})}>
          <Share2 className="i" size={17} aria-hidden />{labels.share}
        </button>
      )}
      <button type="button" className="btn secondary" data-testid="party-copy" onClick={copy}><Copy className="i" size={16} aria-hidden />{copied ? labels.copied : labels.copy}</button>
    </div>
  );
}
