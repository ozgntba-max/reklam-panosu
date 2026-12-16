"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";

const LINKS = [
  { href: "/", label: "Özet" },
  { href: "/hesaplar", label: "Hesaplar" },
  { href: "/oneriler", label: "Öneriler" },
  { href: "/haftalik", label: "Haftalık" },
  { href: "/gecmis", label: "Geçmiş" },
  { href: "/kurulum", label: "Kurulum" },
];

function Nav({ className, kaynak }: { className: string; kaynak: "meta" | "google" | null }) {
  const path = usePathname();
  const suffix = kaynak ? `?kaynak=${kaynak}` : "";
  return (
    <nav className={className} aria-label="Sayfalar">
      {LINKS.map((link) => {
        const on = link.href === "/" ? path === "/" : path === link.href || (link.href === "/hesaplar" && path.startsWith("/hesap/"));
        const href = link.href === "/kurulum" ? link.href : `${link.href}${suffix}`;
        return (
          <Link key={link.href} href={href} className={on ? "is-on" : undefined}>
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

function NavSearch({ className }: { className: string }) {
  const kaynak = useSearchParams().get("kaynak");
  return <Nav className={className} kaynak={kaynak === "meta" || kaynak === "google" ? kaynak : null} />;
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
        <Suspense fallback={<Nav className="rp-nav" kaynak={null} />}>
          <NavSearch className="rp-nav" />
        </Suspense>
        <p className="rp-side-foot">{name}</p>
      </aside>
      <main className="rp-main">{children}</main>
      <Suspense fallback={<Nav className="rp-bottom" kaynak={null} />}>
        <NavSearch className="rp-bottom" />
      </Suspense>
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
