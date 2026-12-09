import type { Metadata, Viewport } from "next";
import "@fontsource-variable/anek-latin/standard.css";
import "@fontsource-variable/anek-devanagari";
import "@fontsource-variable/anek-bangla";
import "@fontsource-variable/anek-tamil";
import "@fontsource-variable/anek-telugu";
import "@fontsource-variable/anek-gujarati";
import "@fontsource-variable/anek-kannada";
import "@fontsource-variable/anek-malayalam";
import "@fontsource-variable/anek-gurmukhi";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Tareekh · your court case, in your language", template: "%s · Tareekh" },
  description:
    "Tareekh is a voice-first companion for Indian litigants: say your case in your own language and hear the next hearing date, what happened last time and what happens next.",
  applicationName: "Tareekh",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#edf3f2",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hi" suppressHydrationWarning>
      <body className="min-h-dvh">
        {children}
      </body>
    </html>
  );
}
