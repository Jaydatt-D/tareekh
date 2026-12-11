import type { Metadata } from "next";
import { HelpView } from "@/components/pages/help-view";

export const metadata: Metadata = { title: "Free legal help" };

export default function HelpPage() {
  return <HelpView lang="en" />;
}
