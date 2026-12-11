"use client";

// Sets <html lang> to the page's language, so the header follows it and
// screen readers read the page in the right voice.

import { useEffect } from "react";

export function DocLang({ lang }: { lang: string }) {
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return null;
}
