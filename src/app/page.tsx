"use client";

/**
 * Tazkiya v8 — kerangka aplikasi MOBILE-ONLY.
 * Seluruh aplikasi selalu tampil sebagai kolom HP (maks 430px) di tengah
 * layar — di perangkat mobile penuh, di desktop terbingkai rapi di atas
 * panggung yang lebih gelap/terang. Navigasi selalu BottomNav kapsul;
 * tata letak desktop/sidebar dihapus total (v7 ke bawah).
 * Gerbang hidrasi, tema (gelap/terang/sistem), transisi
 * antartab, lima menu utama + sub-halaman, pembaca Al-Qur'an, dan Tasbih
 * Digital tetap di satu kerangka ini. Gerbang onboarding v12 menambahkan
 * satu keputusan sebelum kerangka dirender: kunjungan pertama per perangkat
 * diarahkan ke /onboarding (lihat efek "Gerbang onboarding" di bawah).
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AnimatePresence, LazyMotion, domMax, m } from "framer-motion";
import { LoaderCircle } from "lucide-react";
import { Toaster } from "sonner";
import { useWorshipStore } from "@/lib/tazkiya/store";
import { metaColorFor } from "@/lib/tazkiya/colorThemes";
import { isOnboarded, markOnboarded, clearOnboarded, subscribeOnboarding, getOnboardedSnapshot, getOnboardedServerSnapshot } from "@/lib/tazkiya/onboarding";
import { useAuthStore } from "@/lib/auth/auth-store";
import { initSyncBridge } from "@/lib/sync/cloud-sync";
import { BottomNav, type SubPageId, type TabId } from "@/components/tazkiya/BottomNav";
import { SuTopSurface } from "@/components/tazkiya/SuTopSurface";
import { TAB_ENTER, TAB_EXIT } from "@/lib/motion/system";
import { SuioMark } from "@/components/tazkiya/brand";
import { AuthGate } from "@/components/tazkiya/AuthGate";
import { HomePage } from "@/components/tazkiya/HomePage";
import { QuranPage } from "@/components/tazkiya/QuranPage";
import { PrayerPage } from "@/components/tazkiya/PrayerPage";
import { JurnalPage } from "@/components/tazkiya/JurnalPage";
import { ZikirDoaPage } from "@/components/tazkiya/ZikirDoaPage";
import { RizqAmalPage } from "@/components/tazkiya/RizqAmalPage";
import { ProfilePage } from "@/components/tazkiya/ProfilePage";
import { TasbihFullscreen } from "@/components/tazkiya/TasbihFullscreen";
import { TargetSheet } from "@/components/tazkiya/TargetSheet";
import { PrayerReminder } from "@/components/tazkiya/PrayerReminder";
import { usePrayerReminder } from "@/lib/tazkiya/reminder-trigger";
import { FridayFullscreen } from "@/components/tazkiya/FridayFullscreen";
import { useFridayExperience } from "@/lib/tazkiya/friday-trigger";
import type { PrayerId } from "@/lib/tazkiya/types";

/*
 * Pembaca Al-Qur'an dimuat terpisah (lazy) — hanya diunduh saat pengguna
 * membuka surah, sehingga bundle awal tetap kecil di jaringan HP.
 */
const QuranReader = dynamic(() => import("@/components/tazkiya/QuranReader").then((mod) => ({ default: mod.QuranReader })), {
  ssr: false,
  loading: () => null,
});

/*
 * Progress dimuat terpisah (lazy) — pustaka grafik tidak membebani
 * bundle awal sehingga aplikasi terasa ringan saat dibuka pertama kali.
 */
const ProgressPage = dynamic(() => import("@/components/tazkiya/ProgressPage").then((m) => ({ default: m.ProgressPage })), {
  ssr: false,
  loading: () => (
    <div aria-busy="true" aria-label="Memuat progress" className="flex h-72 items-center justify-center">
      <LoaderCircle size={26} className="animate-spin text-tk-violet" />
    </div>
  ),
});

const TAB_TITLES: Record<TabId, string> = {
  beranda: "SUIO: Beranda",
  quran: "SUIO: Al-Qur'an",
  sholat: "SUIO: Sholat",
  progress: "SUIO: Progress",
  profil: "SUIO: Profil",
};

const SUBPAGE_TITLES: Record<SubPageId, string> = {
  jurnal: "SUIO: Jurnal Syukur",
  "zikir-doa": "SUIO: Zikir & Doa",
  "rizq-amal": "SUIO: Rizq & Amal",
  "masjid-virtual": "SUIO: Masjid Virtual",
};

/*
 * Liquid Glass v2: judul ringkas untuk veil atas progresif (SuTopSurface) —
 * berbeda dari judul dokumen: tanpa awalan "SUIO:" agar tetap mungil di
 * dalam kaca yang baru terlihat setelah pengguna menggulir.
 */
const TAB_VEIL_TITLES: Record<TabId, string> = {
  beranda: "Beranda",
  quran: "Al-Qur'an",
  sholat: "Sholat",
  progress: "Progress",
  profil: "Profil",
};
const SUBPAGE_VEIL_TITLES: Record<SubPageId, string> = {
  jurnal: "Jurnal Syukur",
  "zikir-doa": "Zikir & Doa",
  "rizq-amal": "Rizq & Amal",
  "masjid-virtual": "Masjid Virtual",
};

/*
 * Tur masjid virtual dimuat terpisah (lazy) — pustaka 3D (three.js) TIDAK
 * pernah membebani bundle awal Beranda; scene baru diunduh saat tur dibuka.
 */
const MasjidVirtualPage = dynamic(
  () => import("@/components/tazkiya/MasjidVirtualPage").then((m) => ({ default: m.MasjidVirtualPage })),
  { ssr: false }
);

/* Deteksi runtime Capacitor (APK) tanpa dependensi langsung. */
function capacitorNative(): boolean {
  try {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    return typeof cap?.isNativePlatform === "function" && cap.isNativePlatform();
  } catch {
    return false;
  }
}

export default function Page() {
  const hydrated = useSyncExternalStore(
    (cb) => useWorshipStore.persist.onFinishHydration(cb),
    () => useWorshipStore.persist.hasHydrated(),
    () => false
  );

  const [tab, setTab] = useState<TabId>("beranda");
  const [subpage, setSubpage] = useState<SubPageId | null>(null);
  const [tasbihFullOpen, setTasbihFullOpen] = useState(false);
  const [targetOpen, setTargetOpen] = useState(false);
  const [reader, setReader] = useState<{ surah: number; ayah?: number } | null>(null);

  const animations = useWorshipStore((s) => s.settings.animations);
  const glassEffects = useWorshipStore((s) => s.settings.glassEffects);
  const glassLevel = useWorshipStore((s) => s.settings.glassLevel);
  const theme = useWorshipStore((s) => s.settings.theme);
  const colorTheme = useWorshipStore((s) => s.settings.colorTheme);
  const [resolvedTheme, setResolvedTheme] = useState<"dark" | "light">("dark");

  const readerRef = useRef<{ surah: number; ayah?: number } | null>(null);
  const tasbihRef = useRef(false);
  useEffect(() => {
    readerRef.current = reader;
    tasbihRef.current = tasbihFullOpen;
  }, [reader, tasbihFullOpen]);

  // Hidrasi manual setelah mount (localStorage).
  useEffect(() => {
    useWorshipStore.persist.rehydrate();
  }, []);

  // Gerbang alur (v14): status onboarding dan autentikasi dikelola
  // TERPISAH. Sesi valid → langsung Beranda; kunjungan pertama tanpa
  // sesi → /onboarding; logout/sesi berakhir → flag onboarding dihapus
  // dan pengguna kembali ke /onboarding (bukan /auth). Mode
  // unconfigured (deployment tanpa Supabase) tetap boleh memakai
  // aplikasi secara lokal seperti sebelumnya. Sesi yang tak kunjung
  // pasti (jaringan lambat) diperlakukan seperti pengguna baru setelah
  // batas 3 detik.
  const router = useRouter();
  const authStatus = useAuthStore((s) => s.status);
  const onboarded = useSyncExternalStore(subscribeOnboarding, getOnboardedSnapshot, getOnboardedServerSnapshot);

  useEffect(() => {
    if (onboarded) return;
    initSyncBridge();
    void useAuthStore.getState().initAuth();
    const t = window.setTimeout(() => {
      if (!isOnboarded() && useAuthStore.getState().status === "loading") router.replace("/onboarding");
    }, 3000);
    return () => window.clearTimeout(t);
  }, [onboarded, router]);

  useEffect(() => {
    if (authStatus === "loading") return;
    if (authStatus === "signedIn") {
      // Pengguna berseksi valid selalu masuk Beranda, apa pun flag-nya.
      if (!onboarded) markOnboarded(); // memberi tahu pelanggan → snapshot berubah
      return;
    }
    if (!onboarded || authStatus === "signedOut") {
      // Logout: hapus flag onboarding agar alur berikutnya adalah
      // onboarding → pilih tema → login, bukan langsung /auth.
      if (authStatus === "signedOut" && onboarded) clearOnboarded();
      router.replace("/onboarding");
    }
    // unconfigured + sudah onboarding → mode lokal, tetap di aplikasi.
  }, [authStatus, onboarded, router]);

  // Tema: data-theme pada <html>; "system" mengikuti preferensi perangkat.
  useEffect(() => {
    const html = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const apply = () => {
      const resolved = theme === "system" ? (mq.matches ? "light" : "dark") : theme;
      html.dataset.theme = resolved;
      // Paket warna Theme Gallery — ikut berubah saat tersinkron antar perangkat.
      html.dataset.color = colorTheme ?? "classic";
      setResolvedTheme(resolved);
      // Warna bilah status/URL browser mengikuti tema aktif.
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", metaColorFor(resolved, colorTheme));
    };
    apply();
    if (theme === "system") {
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [theme, colorTheme]);

  // Saklar "Animasi transisi" juga menghentikan animasi CSS dekoratif
  // agar perangkat lambat tetap ringan bila pengguna mematikan animasi.
  useEffect(() => {
    document.documentElement.dataset.anim = animations ? "on" : "off";
  }, [animations]);

  // Liquid Glass: preset diskrit diterapkan REAL-TIME ke seluruh halaman
  // (data-glass-level → seluruh CSS variable material ikut berganti).
  useEffect(() => {
    document.documentElement.dataset.glass = glassEffects ? "on" : "off";
    document.documentElement.dataset.glassLevel = glassLevel;
  }, [glassEffects, glassLevel]);

  // Judul dokumen per tab / sub-halaman.
  useEffect(() => {
    document.title = subpage ? SUBPAGE_TITLES[subpage] : TAB_TITLES[tab];
  }, [tab, subpage]);

  /*
   * Perbaikan v13: posisi gulir SELALU kembali ke atas saat berpindah tab
   * atau membuka/menutup sub-halaman fitur (Rizq & Amal, Zikir & Doa,
   * Jurnal Syukur). Tanpa ini, konten baru tampil pada posisi gulir lama
   * sehingga halaman terasa "muncul dari bawah". Efek ini sengaja HANYA
   * bergantung pada [tab, subpage] agar membuka sheet/dialog kecil
   * (tasbih, target, pembaca) tidak mengganggu posisi gulir.
   */
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    document.getElementById("konten-tazkiya")?.scrollTo({ top: 0, behavior: "instant" });
  }, [tab, subpage]);

  // Tombol kembali perangkat (khusus APK/Capacitor).
  useEffect(() => {
    if (!capacitorNative()) return;
    let cleanup = () => {};
    (async () => {
      try {
        const plugins = (
          window as unknown as { Capacitor?: { Plugins?: Record<string, { addListener?: (ev: string, cb: () => void) => unknown }> } }
        ).Capacitor?.Plugins;
        const App = plugins?.App;
        if (App?.addListener) {
          const handle = App.addListener("backButton", () => {
            if (readerRef.current) setReader(null);
            else if (tasbihRef.current) setTasbihFullOpen(false);
            else (App as unknown as { exitApp?: () => void }).exitApp?.();
          });
          cleanup = () => {
            try {
              (handle as unknown as { remove?: () => void })?.remove?.();
            } catch {
              /* abaikan */
            }
          };
        }
      } catch {
        /* bukan lingkungan native */
      }
    })();
    return () => cleanup();
  }, []);

  // Status bar mengikuti tema (khusus APK/Capacitor).
  useEffect(() => {
    if (!capacitorNative()) return;
    (async () => {
      try {
        const plugins = (window as unknown as { Capacitor?: { Plugins?: Record<string, { setStyle?: (o: { style: string }) => Promise<void> }> } }).Capacitor?.Plugins;
        await plugins?.StatusBar?.setStyle?.({ style: resolvedTheme === "light" ? "Dark" : "Light" });
      } catch {
        /* abaikan */
      }
    })();
  }, [resolvedTheme]);

  const openReader = useCallback((surah: number, ayah?: number) => setReader({ surah, ayah }), []);
  const closeReader = useCallback(() => setReader(null), []);
  const openTargets = useCallback(() => setTargetOpen(true), []);
  /** "Lanjutkan Tracker" (Fokus Ibadah, halaman Profil) → halaman Sholat. */
  const goTracker = useCallback(() => {
    setSubpage(null);
    setTab("sholat");
  }, []);

  /*
   * Pengingat layar penuh: mesin pemicu berjalan selama aplikasi aktif;
   * overlay hanya disampaikan saat pengguna di Beranda (sesuai spesifikasi).
   * Penyampaian di latar memakai notifikasi sistem bila didukung & diizinkan
   * (lihat reminder-trigger.ts). Refleksi mingguan menunggu reminder:
   * overlay reminder berada di atas dan ProgressPage menerima flag deferred.
   */
  const { reminder, dismiss } = usePrayerReminder(tab === "beranda" && !subpage);
  const closeReminder = useCallback(() => dismiss(), [dismiss]);
  const goScheduleFromReminder = useCallback(() => {
    dismiss();
    setSubpage(null);
    setTab("sholat");
  }, [dismiss]);
  /*
   * Pengalaman khusus Salat Jumat: layar penuh "Jumat Telah Menyapa" muncul
   * N menit sebelum waktu pelaksanaan (mesin friday-trigger). "Mulai
   * Persiapan" menuju halaman Sholat lalu memicu panel kartu Jumat lewat
   * event 'suio-open-friday' (PrayerPage mendengarkannya). Pengingat salat
   * salat reguler TIDAK menampilkan Zuhur pada Jumat (dikuasai mesin Jumat).
   */
  const { friday: fridayExp, dismiss: dismissFriday } = useFridayExperience(tab === "beranda" && !subpage);
  const goFridaySchedule = useCallback(() => {
    dismissFriday();
    setSubpage(null);
    setTab("sholat");
  }, [dismissFriday]);
  const goFridayPrepare = useCallback(() => {
    dismissFriday();
    setSubpage(null);
    setTab("sholat");
    window.setTimeout(() => window.dispatchEvent(new CustomEvent("suio-open-friday")), 350);
  }, [dismissFriday]);
  /*
   * "Catat Salat" dari pengingat → mekanisme pencatatan EXISTING: menuju
   * halaman Sholat lalu membuka dialog pencatatan untuk salat yang bersangkutan.
   * Status tetap dipilih pengguna di dialog (tidak dianggap selesai otomatis).
   * ID dikonsumsi PrayerPage lewat onAutoRecordDone agar tidak terbuka ulang.
   */
  const [recordFromReminder, setRecordFromReminder] = useState<PrayerId | null>(null);
  const goRecordFromReminder = useCallback(
    (prayer: PrayerId) => {
      dismiss();
      setSubpage(null);
      setTab("sholat");
      setRecordFromReminder(prayer);
    },
    [dismiss]
  );

  if (!hydrated || !onboarded) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[var(--tk-shell-bg)]" aria-label="Memuat SUIO">
        <div className="flex flex-col items-center gap-4">
          <SuioMark size={56} glow className="animate-tk-pulse" />
          <div className="text-center">
            <p className="text-[15px] font-bold tracking-[0.06em] text-white light:text-[#202020]">SUIO</p>
            <p className="gs-overline mt-1.5">Sujud in Order</p>
          </div>
        </div>
      </main>
    );
  }

    return (
      <LazyMotion features={domMax} strict>
      {/* Panggung luar (terlihat hanya di layar lebar): rona lebih pekat dari
          kanvas aplikasi agar kolom HP terbingkai jelas, bukan tampak salah. */}
      <main className="relative min-h-dvh w-full bg-[var(--tk-shell-bg)]" aria-label="Aplikasi SUIO">
        {/* Kolom aplikasi, selalu selebar HP, di tengah, semua viewport. */}
        <div className="relative mx-auto min-h-dvh w-full max-w-[430px] bg-tk-stage desktop:shadow-[0_0_0_1px_var(--color-tk-line),0_40px_90px_-40px_rgba(0,0,0,0.6)]">
          <div
            id="konten-tazkiya"
            className="no-scrollbar relative z-10 mx-auto w-full px-4 pb-[var(--tk-nav-reserve)] pt-[max(1.25rem,env(safe-area-inset-top))]"
          >
            <AnimatePresence mode="wait" initial={false}>
              {/*
                Transisi masuk halaman v13 (Bottom to Top Page Entrance):
                konten halaman/tab baru dimulai SEDIKIT DI BAWAH posisi
                akhirnya lalu naik halus ke posisi normal, dikombinasikan
                dengan opacity. Ini transisi TAMPILAN HALAMAN (translateY
                pada pembungkus), bukan memaksa konten menggulir dari bawah.
                Saklar "Animasi transisi" nonaktif → tanpa gerakan (y: 0).
              */}
              <m.div
                key={subpage ?? tab}
                initial={{ opacity: 0, y: 56 * (animations ? 1 : 0) }}
                animate={{ opacity: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  y: animations ? -14 : 0,
                  scale: animations ? 0.992 : 1,
                  transition: animations ? TAB_EXIT : { duration: 0 },
                }}
                transition={animations ? TAB_ENTER : { duration: 0 }}
              >
                {subpage === null && tab === "beranda" && (
                  <HomePage
                    onNavigate={(t) => {
                      setSubpage(null);
                      setTab(t);
                    }}
                    onOpenSubpage={setSubpage}
                  />
                )}
                {subpage === null && tab === "quran" && <QuranPage onOpenReader={openReader} />}
                {subpage === null && tab === "sholat" && (
                  <PrayerPage autoRecord={recordFromReminder} onAutoRecordDone={() => setRecordFromReminder(null)} />
                )}
                {subpage === null && tab === "progress" && <ProgressPage deferredForReminder={!!reminder} />}
                {subpage === null && tab === "profil" && <ProfilePage onOpenTargets={openTargets} onGoTracker={goTracker} />}

                {subpage === "jurnal" && <JurnalPage onBack={() => setSubpage(null)} />}
                {subpage === "zikir-doa" && (
                  <ZikirDoaPage onBack={() => setSubpage(null)} onOpenTasbihFull={() => setTasbihFullOpen(true)} />
                )}
                {subpage === "rizq-amal" && <RizqAmalPage onBack={() => setSubpage(null)} />}
                {subpage === "masjid-virtual" && <MasjidVirtualPage onBack={() => setSubpage(null)} onOpenZikir={() => setSubpage("zikir-doa")} />}
              </m.div>
            </AnimatePresence>
          </div>

          {/* Liquid Glass v2 — veil atas progresif: tak terlihat di paling
              atas halaman, kaca muncul halus mengikuti gulir; judul ringkas
              memberi orientasi saat konten asli sudah tergulir jauh.
              z-20: DI BAWAH dock navigasi (z-30), reader/tasbih (z-40+),
              sheet & dialog (z-50) — tidak pernah menutupi overlay. */}
          <SuTopSurface
            title={subpage ? SUBPAGE_VEIL_TITLES[subpage] : TAB_VEIL_TITLES[tab]}
            showBack={subpage !== null}
            onBack={() => setSubpage(null)}
          />
        </div>

        <AnimatePresence>
          {reader && (
            <QuranReader key={`${reader.surah}-${reader.ayah ?? 0}`} surah={reader.surah} startAyah={reader.ayah} onClose={closeReader} />
          )}
        </AnimatePresence>

        <AnimatePresence>{tasbihFullOpen && <TasbihFullscreen open={tasbihFullOpen} onClose={() => setTasbihFullOpen(false)} slot="harian" />}</AnimatePresence>

        <AnimatePresence>{targetOpen && <TargetSheet onClose={() => setTargetOpen(false)} />}</AnimatePresence>

        {/* Pengingat salat layar penuh — DI ATAS segala overlay (prioritas tertinggi). */}
        <AnimatePresence>
          {reminder ? (
            <PrayerReminder
              key={`${reminder.prayer}-${reminder.time}`}
              prayer={reminder.prayer}
              time={reminder.time}
              next={reminder.next}
              onClose={closeReminder}
              onGoSchedule={goScheduleFromReminder}
              onGoRecord={() => goRecordFromReminder(reminder.prayer)}
            />
          ) : null}
        </AnimatePresence>

        {/* Pengalaman khusus Salat Jumat — di bawah prioritas pengingat salat. */}
        <AnimatePresence>
          {fridayExp ? (
            <FridayFullscreen
              key={fridayExp.date}
              date={fridayExp.date}
              jumatTime={fridayExp.jumatTime}
              fallback={fridayExp.fallback}
              onClose={dismissFriday}
              onGoSchedule={goFridaySchedule}
              onPrepare={goFridayPrepare}
            />
          ) : null}
        </AnimatePresence>

        {/* Gerbang akun: inisialisasi sesi + dialog keputusan data (migrasi/gabung). */}
        <AuthGate />

        {/* Navigasi kapsul mengambang, satu-satunya navigasi, semua perangkat. */}
        <BottomNav
          active={tab}
          onChange={(t) => {
            setSubpage(null);
            setTab(t);
          }}
        />

        <Toaster
          position="top-center"
          gap={8}
          toastOptions={
            resolvedTheme === "light"
              ? {
                  duration: 2600,
                  style: {
                    background: "#ffffff",
                    border: "1px solid #E9E9EC",
                    color: "#1A1A1E",
                    borderRadius: "999px",
                    fontSize: "13px",
                    fontWeight: 600,
                    boxShadow: "0 18px 48px -18px rgba(23,23,26,0.25)",
                  },
                }
              : {
                  duration: 2600,
                  style: {
                    background: "#302925",
                    border: "1px solid #473c34",
                    color: "var(--tk-d-ink-hi)",
                    borderRadius: "999px",
                    fontSize: "13px",
                    fontWeight: 600,
                    boxShadow: "0 18px 48px -18px rgba(12,6,2,0.7)",
                  },
                }
          }
        />
      </main>
    </LazyMotion>
  );
}
