import type { Metadata } from "next";
import { DM_Sans, Playfair_Display, JetBrains_Mono } from "next/font/google";
import { appConfig } from "@/lib/config";
import { defaultTheme, themeBootScript } from "@/lib/theme";
import "./globals.css";

/**
 * Fonts are self-hosted by next/font rather than pulled from the Google Fonts
 * CDN at runtime: the app claims search keeps working offline, and `npm run
 * export` has to produce a static site with no third-party request. The font
 * files are fetched once at build time and then served from our own origin.
 *
 * All three faces are variable, so no `weight` is given — the full axis ships
 * and 400/500/600/700 all resolve from one file per family.
 */
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap" });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", display: "swap" });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

export const metadata: Metadata = {
  title: appConfig.appName,
  description:
    "Find a saree from a private photo and what you remember. Gemini Nano makes the wish on your own device; cloud Gemini only ever indexes sellers' public videos.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      // The server renders the configured default, which is what a first-time
      // visitor gets. A returning visitor's remembered theme is applied by the
      // boot script below BEFORE React hydrates, so this attribute legitimately
      // differs from the server's value and React cannot predict it — hence
      // suppressHydrationWarning, which is shallow and covers only this element.
      data-theme={defaultTheme}
      suppressHydrationWarning
      className={`${dmSans.variable} ${playfair.variable} ${jetbrainsMono.variable} h-full`}
    >
      <head>
        {/* Swaps data-theme to the remembered choice before first paint, so a
            returning visitor never sees the default flash first. See src/lib/theme.ts. */}
        <script dangerouslySetInnerHTML={{ __html: themeBootScript() }} />
      </head>
      <body className="h-full">{children}</body>
    </html>
  );
}
