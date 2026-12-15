"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1>Bir şey ters gitti</h1>
      <p className="rp-lead">Sayfayı yenile. Sürerse Kurulum sayfasına bak.</p>
      <button type="button" className="rp-btn primary" onClick={() => reset()}>
        Yeniden dene
      </button>
    </>
  );
}
