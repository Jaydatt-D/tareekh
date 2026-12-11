"use client";

// A count that rolls up to its value when the page opens (NumberFlow).

import { useEffect, useState } from "react";
import NumberFlow from "@number-flow/react";

export function AnimatedNumber({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const t = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(t);
  }, [value]);
  return <NumberFlow value={shown} locales="en-IN" />;
}
