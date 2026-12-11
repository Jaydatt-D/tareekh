import type { Metadata } from "next";
import { Building2, Check, Phone, Video } from "lucide-react";
import { DocLang } from "@/components/app/doc-lang";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Free legal help" };

const OTHER_WAYS = [
  {
    icon: Building2,
    title: "District Legal Services Authority",
    hi: "ज़िला विधिक सेवा प्राधिकरण (DLSA)",
    body: "Every district court has a legal aid office. Ask for a free lawyer there in person, and take any court paper you have.",
  },
  {
    icon: Video,
    title: "Tele-Law at your Common Service Centre",
    hi: "टेली-लॉ, नज़दीकी CSC पर",
    body: "Talk to a lawyer by video call from the Common Service Centre in your village or block, free of cost.",
  },
];

const ELIGIBLE = [
  "Women and children",
  "Scheduled Castes and Scheduled Tribes",
  "People with disabilities",
  "Industrial workers",
  "People in custody",
  "Victims of trafficking, disasters, ethnic or caste violence",
  "People whose income is below the state's limit",
];

export default function HelpPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-16 sm:px-6 sm:pt-10" lang="en">
      <DocLang lang="en" />
      <p lang="hi" className="text-sm font-medium text-seal">
        मुफ़्त क़ानूनी मदद
      </p>
      <h1 className="mt-1 text-[1.75rem] leading-tight font-semibold text-ink sm:text-[2.25rem]">Free legal help</h1>
      <p className="mt-3 max-w-prose text-[1.05rem] leading-relaxed text-ink/75">
        Tareekh explains what has happened in your case. It does not give legal advice. For advice on what to do next, a lawyer from the Legal Services Authority can help, often for free.
      </p>

      {/* The one thing to do first */}
      <section className="relative mt-7 overflow-hidden rounded-xl bg-seal p-6 text-seal-foreground ring-seal/30 sm:p-7 dark:bg-seal-soft dark:text-ink dark:ring-1" aria-labelledby="call">
        <span aria-hidden className="pointer-events-none absolute -top-20 -right-16 size-60 rounded-full bg-white/[0.07] dark:bg-seal/[0.06]" />
        <p lang="hi" className="relative text-sm text-seal-foreground/80 dark:text-seal">
          15100 पर कॉल कीजिए
        </p>
        <h2 id="call" className="relative mt-1 text-2xl font-semibold">
          Call <span className="tnum">15100</span>
        </h2>
        <p className="relative mt-2 max-w-md text-seal-foreground/85 dark:text-ink/80">The national legal services helpline. A trained person tells you if you can get a free lawyer, and where to go.</p>
        <Button asChild size="lg" className="relative mt-5 h-12 rounded-lg bg-white px-6 text-base text-seal hover:bg-white/90 dark:bg-seal dark:text-seal-foreground dark:hover:bg-seal/90">
          <a href="tel:15100">
            <Phone aria-hidden /> Call <span className="tnum">15100</span>
          </a>
        </Button>
      </section>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {OTHER_WAYS.map((w) => (
          <section key={w.title} className="rounded-xl border bg-card p-5 shadow-soft">
            <span className="grid size-10 place-items-center rounded-xl bg-seal-soft text-seal">
              <w.icon className="size-5" aria-hidden />
            </span>
            <h2 className="mt-3 text-[1.05rem] leading-snug font-semibold">{w.title}</h2>
            <p lang="hi" className="text-sm text-muted-foreground">
              {w.hi}
            </p>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-ink/80">{w.body}</p>
          </section>
        ))}
      </div>

      <section className="mt-4 rounded-xl border bg-card p-5 shadow-soft sm:p-6" aria-labelledby="who">
        <h2 id="who" className="text-lg font-semibold">
          Who can get a free lawyer
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Section 12 of the Legal Services Authorities Act, 1987. Your DLSA confirms eligibility.</p>
        <ul className="mt-4 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
          {ELIGIBLE.map((e) => (
            <li key={e} className="flex gap-2.5 text-[0.98rem] text-ink">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-seal-soft text-seal">
                <Check className="size-3.5" aria-hidden />
              </span>
              {e}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
