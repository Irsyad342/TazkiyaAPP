/**
 * SUIO Liquid Glass v2 — sumber progres gulir bersama (satu-satunya).
 *
 * Semua permukaan glass yang bereaksi terhadap gulir (veil atas SuTopSurface,
 * dock navigasi mengambang) berlangganan ke SATU listener `scroll` PASSIVE
 * yang dibungkus `requestAnimationFrame` — bukan satu listener per komponen.
 * Nilai progres (0..1) TIDAK pernah memicu re-render React: setiap pelanggan
 * menulisnya langsung sebagai CSS custom property (`--su-scroll`) pada elemen
 * miliknya, sehingga animasi blur/transparansi dikerjakan compositor CSS
 * tanpa membebani thread utama saat menggulir di Android menengah.
 *
 * Progres dibatasi rentang tetap (RANGE px gulir dari paling atas → 1) agar
 * efek blur selalu bertahap dan tidak pernah berubah mendadak.
 */

const RANGE = 120;

type ScrollSub = (progress: number) => void;

const subs = new Set<ScrollSub>();

let progress = 0;
let rafId = 0;
let refCount = 0;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function measure(): void {
  rafId = 0;
  const y = window.scrollY || window.pageYOffset || 0;
  const next = clamp01(y / RANGE);
  if (next === progress) return;
  progress = next;
  subs.forEach((sub) => sub(progress));
}

function onScroll(): void {
  if (rafId) return;
  rafId = window.requestAnimationFrame(measure);
}

function attach(): void {
  refCount += 1;
  if (refCount === 1) {
    window.addEventListener("scroll", onScroll, { passive: true });
    // Sinkron kondisi awal: halaman bisa dibuka/dipulihkan di posisi gulir
    // tengah (pemulihan sesi browser), bukan selalu di paling atas.
    measure();
  }
}

function detach(): void {
  refCount -= 1;
  if (refCount <= 0) {
    refCount = 0;
    window.removeEventListener("scroll", onScroll);
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }
}

/** Berlangganan progres gulir bersama; kembalikan fungsi berhenti langganan. */
export function subscribeGlassScroll(sub: ScrollSub): () => void {
  attach();
  subs.add(sub);
  return () => {
    subs.delete(sub);
    detach();
  };
}

/** Progres terkini (0..1) — untuk sinkronisasi tampilan pertama. */
export function glassScrollNow(): number {
  return progress;
}
