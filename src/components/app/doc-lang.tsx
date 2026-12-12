"use client";

// Sets <html lang> to the page's language, so the header follows it and
// screen readers read the page in the right voice.

import { useLayoutEffect } from "react";
import { setPageLang } from "@/components/app/app-lang";

export function DocLang({ lang }: { lang: string }) {
  // A layout effect: it runs before the sidebar and header read <html lang>
  // in their effects, so they never show the root's Hindi for a frame first.
  useLayoutEffect(() => {
    setPageLang(lang);
  }, [lang]);
  return null;
}
