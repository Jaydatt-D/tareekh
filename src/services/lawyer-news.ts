// "Has my lawyer sent anything?": updates waiting for a yes, and the last two
// weeks' reminders and notes, across all of a person's cases. Said by the
// chat and by the page mic alike.

import type { Lang } from "@/core/domain/types";
import { phraseLang } from "@/core/i18n/languages";
import { shortDate } from "@/core/speech/format";
import { GLOBAL_WORDS } from "@/core/voice-commands/global-words";
import { caseFile } from "@/platform/repositories/case-file";
import { userIdOfOwner } from "@/services/accounts";
import { clientSide } from "@/services/lawyer-service";

export async function lawyerNews(owner: string | null, lang: Lang): Promise<string> {
  const w = GLOBAL_WORDS[lang];
  if (!owner || !userIdOfOwner(owner)) return w.signIn;
  const news = await clientSide.news(owner);
  if (!news.hasLawyer) return w.noLawyer;
  const titles = new Map((await caseFile.list(owner, 50).catch(() => [])).map((c) => [c.cnr, c.title]));
  const title = (cnr: string) => titles.get(cnr) ?? cnr;
  const pl = phraseLang(lang);
  const said = [
    ...news.pending.slice(0, 3).map((r) => w.pending(r.lawyerName ?? "", title(r.cnr))),
    ...news.messages.slice(0, 3).map((m) => w.message(m.lawyerName ?? "", m.kind, shortDate(m.sendOn, pl), title(m.cnr), m.text)),
  ];
  return said.length ? said.join(" ") : w.nothingNew;
}
