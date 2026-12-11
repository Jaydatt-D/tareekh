"use client";

// General rules: the questions litigants ask most, answered in plain words,
// written by hand in every language. Not advice about the person's own case.

import { BookOpen, Volume2 } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { RULES, RULES_UI, RULE_TOPICS } from "@/core/rules/topics";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export function GeneralRules({ lang, onSay, sayLabel }: { lang: Lang; onSay?: (text: string) => void; sayLabel?: string }) {
  const rules = RULES[lang];
  return (
    <section aria-label={RULES_UI[lang].title}>
      <h3 className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
        <BookOpen className="size-4" aria-hidden /> {RULES_UI[lang].title}
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">{RULES_UI[lang].hint}</p>
      <Accordion type="single" collapsible className="mt-2">
        {RULE_TOPICS.map((t) => (
          <AccordionItem key={t} value={t}>
            <AccordionTrigger className="py-3.5 text-left text-[1rem] font-medium text-ink">{rules[t].q}</AccordionTrigger>
            <AccordionContent className="text-[0.98rem] leading-relaxed text-ink/85">
              <p>{rules[t].a}</p>
              {onSay && (
                <button type="button" onClick={() => onSay(rules[t].q)} className="press mt-2.5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-stamp-soft px-3 text-sm font-semibold text-stamp hover:bg-stamp/10">
                  <Volume2 className="size-4" aria-hidden /> {sayLabel ?? rules[t].q}
                </button>
              )}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
