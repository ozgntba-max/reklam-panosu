import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1>Sayfa bulunamadı</h1>
      <p className="rp-lead">Bu hesap ya da sayfa yok.</p>
      <Link href="/">Özete dön</Link>
    </>
  );
}
