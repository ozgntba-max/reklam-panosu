"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const LINKS = [
  { href: "/", label: "Özet" },
  { href: "/hesaplar", label: "Hesaplar" },
  { href: "/oneriler", label: "Öneriler" },
  { href: "/haftalik", label: "Haftalık" },
  { href: "/gecmis", label: "Geçmiş" },
  { href: "/kurulum", label: "Kurulum" },
];

function Nav({ className }: { className: string }) {
  const path = usePathname();
  return (
    <nav className={className} aria-label="Sayfalar">
      {LINKS.map((link) => {
        const on = link.href === "/" ? path === "/" : path === link.href || (link.href === "/hesaplar" && path.startsWith("/hesap/"));
        return (
          <Link key={link.href} href={link.href} className={on ? "is-on" : undefined}>
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Shell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="rp-app">
      <aside className="rp-side">
        <div className="rp-brand">
          <span className="rp-mark" aria-hidden="true">
            <i /><i /><i /><i />
          </span>
          <div>
            <strong>Reklam Panosu</strong>
            <em>Meta ve Google</em>
          </div>
        </div>
        <Nav className="rp-nav" />
        <p className="rp-side-foot">{name}</p>
      </aside>
      <main className="rp-main">{children}</main>
      <Nav className="rp-bottom" />
    </div>
  );
}

export function Gate() {
  return (
    <div className="rp-gate">
      <div className="rp-gate-card rp-card">
        <h1>Giriş gerekli</h1>
        <p>Bu paneli açmak için Grok Bot hesabınla giriş yap.</p>
      </div>
    </div>
  );
}
