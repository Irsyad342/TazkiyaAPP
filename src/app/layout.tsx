import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Amiri_Quran, Fraunces } from "next/font/google";
import { GlobalMotionGuard } from "@/components/tazkiya/GlobalMotionGuard";
import "./globals.css";
/* Liquid Glass v2 — material kaca progresif; DIIMPOR SETELAH globals.css
   agar override-nya berada di urutan terakhir @layer utilities. */
import "./liquid-glass.css";

/*
 * SUIO v13 — rebranding dari Tazkiya. Tipografi tidak berubah:
 * General Sans (Fontshare, ITF Free Font License) menjadi SATU-SATUNYA
 * keluarga latin aplikasi — body, judul, dan angka display. Font inilah
 * yang dipakai desain task-planner premium pada referensi: bentuk huruf
 * geometris-humanis, x-height tinggi, digit rapi untuk countdown.
 * Amiri Quran tetap khusus teks Arab (mucakhat naskh).
 */
const generalSans = localFont({
  src: [
    { path: "./fonts/GeneralSans-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/GeneralSans-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/GeneralSans-Semibold.woff2", weight: "600", style: "normal" },
    { path: "./fonts/GeneralSans-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-gs",
  display: "swap",
});

/*
 * Amiri Quran hanya diperlukan saat teks Arab tampil (Pembaca Al-Qur'an).
 * preload: false membuat font ±200 KB ini TIDAK diunduh di buka pertama —
 * browser mengunduhnya otomatis begitu teks .quran-arabic dirender.
 */
const amiriQuran = Amiri_Quran({
  variable: "--font-amiri",
  subsets: ["arabic"],
  weight: "400",
  display: "swap",
  preload: false,
});

/*
 * Fraunces — serif display elegan KHUSUS headline Pengingat Salat layar
 * penuh (identitas visual atmosferik). preload: false → tidak memengaruhi
 * buka pertama aplikasi; hanya terunduh saat reminder dirender.
 */
const fraunces = Fraunces({
  variable: "--font-pr",
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "SUIO: Sujud in Order, Pelacak Ibadah Harian",
  description:
    "SUIO (Sujud in Order) membantu Anda mencatat, memantau, dan meningkatkan konsistensi ibadah harian: salat wajib, Al-Qur'an, zikir, dan aktivitas lainnya.",
  keywords: ["SUIO", "Sujud in Order", "pelacak ibadah", "salat", "Al-Qur'an", "zikir", "tasbih"],
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    /* Apple touch icon: versi LIGHT permanen (kotak penuh — iOS yang membulatkan),
       dipakai juga saat "Add to Home Screen" di Safari/iOS. */
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#292522",
  width: "device-width",
  initialScale: 1,
  /* PWA ter-install: pinch dua jari adalah gesture aplikasi (tumpukan kartu),
     bukan zoom halaman — matikan zoom viewport. */
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

/**
 * Terapkan tema lebih awal (sebelum hidrasi React) agar tidak ada kilatan
 * tema yang salah. Membaca langsung dari localStorage yang sama dengan
 * store Tazkiya; tanpa preferensi tersimpan → DARK (identitas v7).
 */
const themeInitScript = `(function(){try{var r=localStorage.getItem("tazkiya-store-v1");if(!r)return;var s=JSON.parse(r).state&&JSON.parse(r).state.settings;if(!s)return;var t=s.theme||"dark";if(t==="system"){t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";}document.documentElement.dataset.theme=t;document.documentElement.dataset.anim=s.animations===false?"off":"on";document.documentElement.dataset.glass=s.glassEffects===false?"off":"on";var gl=s.glassLevel||(typeof s.glassIntensity==="number"?(s.glassIntensity<34?"subtle":s.glassIntensity<67?"balanced":"strong"):"balanced");document.documentElement.dataset.glassLevel=gl;var ob=location.pathname==="/onboarding";var ct=ob?"classic":(s.colorTheme||"classic");if(ct!=="classic")document.documentElement.dataset.color=ct;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",ob?(t==="light"?"#F6F2EB":"#292522"):(t==="light"?(ct==="electric"?"#DFE3F2":"#F2F2F4"):(ct==="electric"?"#171A2C":"#292522")));}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    /* data-v="10": penanda generasi desain untuk verifikasi deployment. */
    <html lang="id" data-theme="dark" data-v="10" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        className={`${generalSans.variable} ${amiriQuran.variable} ${fraunces.variable} antialiased bg-background text-foreground`}
      >
        {/* Pause semua animasi CSS saat tab tersembunyi (hemat baterai,
            lanjut dari posisi terakhir — lihat GlobalMotionGuard). */}
        <GlobalMotionGuard />
        {children}
      </body>
    </html>
  );
}
