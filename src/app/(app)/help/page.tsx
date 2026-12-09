import type { Metadata } from "next";
import { Phone, Video, Building2 } from "lucide-react";

export const metadata: Metadata = { title: "Free legal help" };

const WAYS = [
  {
    icon: Phone,
    title: "Call 15100",
    hi: "15100 पर कॉल कीजिए",
    body: "The national legal services helpline. A trained person tells you if you can get a free lawyer and where to go.",
    action: { href: "tel:15100", label: "Call 15100" },
  },
  {
    icon: Building2,
    title: "District Legal Services Authority (DLSA)",
    hi: "ज़िला विधिक सेवा प्राधिकरण",
    body: "Every district court has a legal aid office. You can ask for a free lawyer there in person. Take any court paper you have.",
  },
  {
    icon: Video,
    title: "Tele-Law at your Common Service Centre",
    hi: "टेली-लॉ, नज़दीकी CSC पर",
    body: "Talk to a lawyer by video call from the Common Service Centre (CSC) in your village or block, free of cost.",
  },
];

const ELIGIBLE = [
  "Women and children",
  "Members of Scheduled Castes and Scheduled Tribes",
  "People with disabilities",
  "Industrial workers",
  "People in custody",
  "Victims of trafficking, disasters, ethnic or caste violence",
  "People whose income is below the limit set by the state",
];

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      <h1 className="display text-[2.2rem]">Free legal help</h1>
      <p lang="hi" className="mt-1 text-xl text-ink/75">
        मुफ़्त क़ानूनी मदद
      </p>
      <p className="mt-4 max-w-prose text-lg text-ink/80">
        Tareekh explains what has happened in your case. It does not give legal advice. For advice on what to do next, a lawyer from the Legal Services Authority can help you, often for free.
      </p>

      <ul className="mt-6 space-y-3">
        {WAYS.map((w) => (
          <li key={w.title} className="flex gap-4 rounded-[1.75rem] bg-card p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-seal-soft text-seal">
              <w.icon className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="display text-lg">{w.title}</h2>
              <p lang="hi" className="text-ink/70">
                {w.hi}
              </p>
              <p className="mt-1 text-ink/80">{w.body}</p>
              {w.action && (
                <a href={w.action.href} className="press mt-3 inline-flex h-12 items-center gap-2 rounded-full bg-seal px-5 font-semibold text-white hover:bg-seal/90">
                  <Phone className="size-4" aria-hidden /> {w.action.label}
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>

      <section className="mt-8 rounded-[1.75rem] bg-card p-5">
        <h2 className="display text-lg">Who can get a free lawyer</h2>
        <p className="mt-1 text-sm text-muted-foreground">Under Section 12 of the Legal Services Authorities Act, 1987. Your DLSA confirms eligibility.</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {ELIGIBLE.map((e) => (
            <li key={e} className="rounded-xl bg-paper px-3 py-2.5">
              {e}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
