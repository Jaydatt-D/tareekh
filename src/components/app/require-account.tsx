// The personal pages (the chat, My cases, a case) need someone signed in:
// everything on them is that person's own. Anyone else sees the sign-in
// screen in place of the page, and the page itself once they sign in.

import { unstable_rethrow } from "next/navigation";
import type { Lang } from "@/core/domain/types";
import { currentUser, type User } from "@/services/accounts";
import { SignIn } from "@/components/app/sign-in";
import { demoPersonLogin } from "@/services/person-demo";

/** The signed-in person on a page, or null (also outside a request, in a test). */
export async function pageUser(): Promise<User | null> {
  try {
    return await currentUser();
  } catch (err) {
    unstable_rethrow(err);
    return null;
  }
}

export async function RequireAccount({ children, lang }: { children: React.ReactNode; lang?: Lang }) {
  if (!(await pageUser())) return <SignIn lang={lang} demo={await demoPersonLogin()} />;
  return <>{children}</>;
}
