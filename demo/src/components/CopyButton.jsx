import { useState } from 'react';

export default function CopyButton({ text }) {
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
    <button type="button" className="copy-btn" onClick={copy} aria-label="Copy install command">
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}
