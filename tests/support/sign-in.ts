// A signed-in account for route tests: its owner id ("u:<id>") and the cookie its browser sends.

import { accounts } from "@/services/accounts";

export async function signedIn(id: string, name = "Test Person"): Promise<{ owner: string; cookie: string }> {
  const res = await accounts.signIn(id, name, true);
  if ("problem" in res) throw new Error(`could not sign in ${id}: ${res.problem}`);
  return { owner: `u:${res.user.id}`, cookie: `tareekh_user=${res.token}` };
}
