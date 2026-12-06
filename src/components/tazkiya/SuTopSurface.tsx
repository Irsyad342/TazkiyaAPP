"use client";

/**
 * SUIO Liquid Glass v2 — VEIL ATAS PROGRESIF (progressive scroll blur).
 *
 * Permukaan kaca mengambang di tepi atas kolom aplikasi yang BERSIFAT
 * INVISIBEL saat halaman berada di paling atas (konten utama tampil jelas,
 * tanpa lapisan gelap), lalu perlahan mendapatkan material glass saat
 * pengguna menggulir: tint naik, blur bertambah, saturasi menguat, hairline
 * bawah muncul — semuanya dikendalikan SATU variabel CSS `--su-scroll`
 * (0..1) yang ditulis langsung via listener gulir bersama (rAF + passive).
 * Tidak ada re-render React per piksel gulir.
 *
 * Karakter material (mengikuti referensi Liquid Glass):
 * - Blur "melarut" ke bawah (mask gradasi) — bukan bar keras.
 * - Judul halaman kecil muncul di tengah gulir untuk orientasi.
 * - Sub-halaman mendapat tombol kembali kaca bulat yang mengapung —
 *   berguna saat header asli sudah tergulir jauh.
 *
 * Aksesibilitas & performa:
 * - Seluruh permukaan dekoratif `pointer-events: none` — tidak pernah
 *   menghalangi sentuhan konten; satu-satunya interaktif adalah tombol
 *   kembali, dan hanya ketika benar-benar terlihat (visibility).
 * - `data-glass="off"` → fallback gradasi solid tanpa backdrop-filter.
 * - `prefers-reduced-motion` → transisi appearance dimatikan (nilai
 *   terikat gulir tetap bekerja karena mengikuti posisi jari, bukan
 *   animasi otonom).
 */

import { useEffect, useRef } from "react";
import { ChevronLeft } from "lucide-react";
import { subscribeGlassScroll, glassScrollNow } from "@/lib/tazkiya/scroll-progress";

export function SuTopSurface({
  title,
  showBack = false,
  onBack,
}: {
  /** Judul ringkas halaman aktif — muncul halus di tengah gulir. */
  title: string;
  /** Sub-halaman: tampilkan tombol kembali kaca bulat saat sudah menggulir. */
  showBack?: boolean;
  onBack?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = (p: number) => {
      el.style.setProperty("--su-scroll", p.toFixed(3));
      const next = p > 0.55 ? "1" : "0";
      if (el.dataset.scrolled !== next) el.dataset.scrolled = next;
    };
    apply(glassScrollNow());
    return subscribeGlassScroll(apply);
  }, []);

  return (
    <div
      ref={ref}
      data-scrolled="0"
      className="su-topbar pointer-events-none fixed inset-x-0 top-0 z-20 mx-auto w-full max-w-[430px]"
    >
      {/* Lapisan veil: blur progresif + tint glass — murni dekoratif.
          Blur & tint dipisah sebagai SAUDARA (opacity induk akan merusak
          sampel backdrop-filter), keduanya memudar bersama --su-scroll. */}
      <div className="su-veil" aria-hidden="true">
        <span className="su-veil-blur" />
        <span className="su-veil-tint" />
      </div>
      {/* Baris konten ringkas: kembali (sub-halaman) + judul orientasi. */}
      <div className="su-topbar-row">
        {showBack && onBack ? (
          <button
            type="button"
            aria-label="Kembali"
            onClick={onBack}
            className="su-topbar-back tap"
          >
            <ChevronLeft size={19} strokeWidth={2.1} />
          </button>
        ) : null}
        <span aria-hidden="true" className="su-topbar-title">
          {title}
        </span>
      </div>
    </div>
  );
}
