import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "PulseScore · B2B Customer Health OS",
    template: "%s · PulseScore",
  },
  description: "Awwwards-grade Customer Health Scoring Console with real-time multi-signal telemetry.",
};

const themeBootScript = `(function(){try{var s=localStorage.getItem("pulsescore-theme");var t=s==="light"||s==="dark"?s:"dark";var r=document.documentElement;r.dataset.theme=t;r.classList.add(t);r.style.colorScheme=t;}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} h-full dark`}
      data-theme="dark"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="flex min-h-full flex-col selection:bg-blue-500/25">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
