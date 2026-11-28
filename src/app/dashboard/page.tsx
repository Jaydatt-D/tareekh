import Link from "next/link";
import { BellRing, CalendarDays, FolderOpen, Landmark, MessageCircle, Mic, Phone, Send } from "lucide-react";
import { db } from "@/server/data/db";
import { formatDate } from "@/lib/i18n/languages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SiteHeader } from "@/components/layout/site-header";
import { cn } from "@/lib/utils";
import SendNow from "@/components/dashboard/send-now";

export const dynamic = "force-dynamic";

function istDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
}

function daysUntil(date: string) {
  const ms = new Date(`${date}T00:00:00+05:30`).getTime() - Date.now();
  return Math.ceil(ms / 86_400_000);
}

function maskPhone(p: string) {
  return p.replace(/(\+91)(\d{2})\d{5}(\d{3})/, "$1 $2•••••$3");
}

const STATUS = {
  scheduled: { label: "Scheduled", className: "bg-saffron/20 text-foreground" },
  sent: { label: "Sent", className: "bg-success/15 text-success" },
  failed: { label: "Failed", className: "bg-destructive/10 text-destructive" },
} as const;

export default function Dashboard() {
  const cases = db.listCases();
  const reminders = db.listReminders();
  const upcoming = cases.filter((c) => c.nextDate && daysUntil(c.nextDate) >= 0).length;
  const scheduled = reminders.filter((r) => r.status === "scheduled").length;
  const sent = reminders.filter((r) => r.status === "sent").length;

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader>
        <Button asChild size="sm" className="gap-1.5 rounded-full">
          <Link href="/">
            <Mic data-icon="inline-start" aria-hidden /> Ask about a case
          </Link>
        </Button>
      </SiteHeader>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 pt-8 pb-12">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My cases</h1>
          <p className="text-sm text-muted-foreground">Cases you asked about, and the reminders Tareekh will send before each hearing.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Stat icon={<FolderOpen aria-hidden />} label="Tracked cases" value={cases.length} />
          <Stat icon={<CalendarDays aria-hidden />} label="Upcoming hearings" value={upcoming} />
          <Stat icon={<BellRing aria-hidden />} label="Reminders" value={reminders.length} hint={`${scheduled} scheduled · ${sent} sent`} />
        </div>

        <Tabs defaultValue="cases" className="gap-4">
          <TabsList>
            <TabsTrigger value="cases">Cases</TabsTrigger>
            <TabsTrigger value="reminders">Reminders</TabsTrigger>
          </TabsList>

          <TabsContent value="cases">
            {cases.length === 0 ? (
              <Empty
                icon={<FolderOpen aria-hidden />}
                title="No cases yet"
                text="Ask about a case on the home screen and it will appear here."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {cases.map((c) => {
                  const days = c.nextDate ? daysUntil(c.nextDate) : undefined;
                  return (
                    <Card key={c.cnr} className="gap-4 shadow-sm">
                      <CardHeader>
                        <CardTitle className="text-base">{c.title}</CardTitle>
                        <CardDescription className="flex items-center gap-1.5">
                          <Landmark className="size-3.5" aria-hidden /> {c.court}
                        </CardDescription>
                        {c.source === "sample" && (
                          <CardAction>
                            <Badge variant="secondary" className="rounded-full">
                              Sample data
                            </Badge>
                          </CardAction>
                        )}
                      </CardHeader>
                      <CardContent className="flex flex-col gap-3">
                        <div className="flex items-center justify-between rounded-xl bg-secondary px-4 py-3">
                          <div className="flex items-center gap-3">
                            <CalendarDays className="size-5 text-primary" aria-hidden />
                            <div>
                              <div className="text-xs text-muted-foreground">Next hearing</div>
                              <div className="font-semibold">{c.nextDate ? formatDate(c.nextDate, c.lang) : "—"}</div>
                            </div>
                          </div>
                          {days !== undefined && (
                            <Badge className={cn("rounded-full", days < 0 ? "bg-muted text-muted-foreground" : days <= 3 ? "bg-saffron text-[oklch(0.22_0.02_40)]" : "bg-primary/10 text-primary")}>
                              {days < 0 ? "Past" : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `in ${days} days`}
                            </Badge>
                          )}
                        </div>
                        {c.lastSummary && (
                          <p className="text-sm leading-relaxed text-foreground/85" lang={c.lang}>
                            {c.lastSummary}
                          </p>
                        )}
                      </CardContent>
                      <CardFooter className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="font-mono">CNR {c.cnr}</span>
                        <span className="flex items-center gap-1">
                          <ChannelIcon channel={c.channel} /> {c.channel}
                        </span>
                        {c.phone && <span>{maskPhone(c.phone)}</span>}
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="reminders">
            {reminders.length === 0 ? (
              <Empty icon={<BellRing aria-hidden />} title="No reminders yet" text="Tap “Remind me” after an answer, or ask on WhatsApp." />
            ) : (
              <Card className="py-0 shadow-sm">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Case</TableHead>
                      <TableHead>Hearing</TableHead>
                      <TableHead>Send at (IST)</TableHead>
                      <TableHead>Channel</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="pr-4 text-right" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reminders.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="pl-4 font-mono text-xs">{r.cnr}</TableCell>
                        <TableCell>{formatDate(r.hearingDate, "en")}</TableCell>
                        <TableCell className="text-muted-foreground">{istDateTime(r.sendAt)}</TableCell>
                        <TableCell>
                          <span className="flex items-center gap-1.5">
                            {r.channel === "call" ? <Phone className="size-3.5" aria-hidden /> : <MessageCircle className="size-3.5" aria-hidden />}
                            {r.channel === "call" ? "Call" : "WhatsApp"}
                          </span>
                        </TableCell>
                        <TableCell className="max-w-64 whitespace-normal">
                          <Badge className={cn("rounded-full", STATUS[r.status].className)}>{STATUS[r.status].label}</Badge>
                          {r.error && <div className="mt-1 text-xs text-muted-foreground">{r.error}</div>}
                        </TableCell>
                        <TableCell className="pr-4 text-right">{r.status !== "sent" && <SendNow id={r.id} />}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function Stat({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: number; hint?: string }) {
  return (
    <Card className="gap-0 py-4 shadow-sm">
      <CardContent className="flex items-center gap-4 px-4">
        <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary [&_svg]:size-5">{icon}</span>
        <div>
          <div className="text-2xl font-semibold tabular-nums">{value}</div>
          <div className="text-xs text-muted-foreground">
            {label}
            {hint ? ` · ${hint}` : ""}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Empty({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <Card className="items-center border-dashed py-12 text-center shadow-none">
      <span className="grid size-12 place-items-center rounded-full bg-secondary text-secondary-foreground [&_svg]:size-5">{icon}</span>
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      <Button asChild variant="outline" className="rounded-full">
        <Link href="/">
          <Send data-icon="inline-start" aria-hidden /> Ask about a case
        </Link>
      </Button>
    </Card>
  );
}

function ChannelIcon({ channel }: { channel: string }) {
  if (channel === "whatsapp") return <MessageCircle className="size-3" aria-hidden />;
  if (channel === "phone") return <Phone className="size-3" aria-hidden />;
  return <Mic className="size-3" aria-hidden />;
}
