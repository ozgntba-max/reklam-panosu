"use client";

import { useEffect, useState } from "react";

export function CopyButton({ text, label = "Metni kopyala" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="rp-btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          window.setTimeout(() => setDone(false), 1600);
        } catch {
          setDone(false);
        }
      }}
    >
      {done ? "Kopyalandı" : label}
    </button>
  );
}

export function CallbackUrl({ path, label }: { path: string; label: string }) {
  const [url, setUrl] = useState(`panel-adresin${path}`);
  useEffect(() => {
    setUrl(window.location.origin + path);
  }, [path]);
  return (
    <p className="rp-url">
      <span>{label}</span>
      <code>{url}</code>
      <CopyButton text={url} label="Kopyala" />
    </p>
  );
}
