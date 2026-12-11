// Between pages: the header stays and this shows at once, so a tap never
// looks ignored while the next page comes from the server. It fades in only
// after a moment, so a quick page change doesn't flash it.

import { Dots } from "@/components/app/chat/typing";

export default function Loading() {
  return (
    <div className="late-in grid flex-1 place-items-center py-24 text-muted-foreground" role="status" aria-busy="true">
      <Dots />
    </div>
  );
}
