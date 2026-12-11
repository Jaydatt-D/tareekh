// A quiet hand-off between pages: the old page fades out quickly, the new
// one settles in a moment later. Used from each section's template.tsx, which
// remounts on every navigation, so the header and sidebar (in the layouts)
// stay put while only the page content moves.

import { ViewTransition } from "react";

export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
