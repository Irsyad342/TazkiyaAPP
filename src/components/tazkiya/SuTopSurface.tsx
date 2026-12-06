"use client";

/**
 * SUIO Liquid Glass v2.1 — VEIL ATAS PROGRESIF (progressive scroll blur).
 *
 * LAPISAN KACA MURNI — tanpa nama halaman, tanpa indikator, tanpa garis.
 * Permukaan kaca mengambang di tepi atas kolom aplikasi yang BERSIFAT
 * INVISIBEL saat halaman berada di paling atas (konten utama tampil jelas),
 * lalu perlahan mendapatkan material glass saat pengguna menggulir: tint
 * naik, blur tipis bertambah, saturasi menguat — semuanya dikendalikan SATU
 * variabel CSS `--su-scroll` (0..1) yang ditulis langsung via listener gulir
 * bersama (rAF + passive). Tidak ada re-render React per piksel gulir.
 *
 * Satu-satunya konten di dalam veil: tombol kembali kaca bulat pada
 * sub-halaman (kontrol navigasi, bukan indikator) yang mengapung setelah
 * header asli tergulir jauh. Judul section tetap hidup di konten halaman.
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

export function SuTopSurface({ showBack = false, onBack }: { showBack?: boolean; onBack?: () => void }) {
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
      {/* Lapisan veil: blur progresif + tint glass — murni dekoratif, tanpa
          garis tepi. Blur & tint dipisah sebagai SAUDARA (opacity induk akan
          merusak sampel backdrop-filter), keduanya memudar bersama
          --su-scroll secara kontinu. */}
      <div className="su-veil" aria-hidden="true">
        <span className="su-veil-blur" />
        <span className="su-veil-tint" />
      </div>
      {/* Sub-halaman: tombol kembali kaca bulat yang mengapung setelah
          header asli tergulir jauh — tanpa label halaman. */}
      {showBack && onBack ? (
        <div className="su-topbar-row">
          <button type="button" aria-label="Kembali" onClick={onBack} className="su-topbar-back tap">
            <ChevronLeft size={19} strokeWidth={2.1} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
