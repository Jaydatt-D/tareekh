// Every console page checks the password itself. The layout shows the login
// screen, but a page's own server code would still run without this.

import { headers } from "next/headers";
import { hasConsoleAccess } from "@/platform/http";

export async function consoleAllowed(): Promise<boolean> {
  return hasConsoleAccess((await headers()).get("cookie"));
}
