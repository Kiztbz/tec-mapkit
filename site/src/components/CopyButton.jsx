import { useState } from 'react';

export default function CopyButton({ text, label = 'Copy install command' }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard permission denied — nothing to fall back to */
    }
  };

  return (
    <button type="button" className="copy-btn" onClick={copy} aria-label={label}>
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}
