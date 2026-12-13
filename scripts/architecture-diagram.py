"""Generates docs/architecture.svg: Tareekh's whole system on one page."""
import sys
from html import escape

W, H = 1600, 1180
INK = "#0d1d1e"
STAMP = "#0f5c63"
STAMP_SOFT = "#e6f0ef"
PAPER = "#f5f7f7"
SEAL = "#2d6a3e"
SEAL_SOFT = "#e1efe4"
AMBER = "#8a5600"
AMBER_SOFT = "#f7ebd3"
RED = "#b3261e"
MUTED = "#4f5d5e"
LINE = "#c8d6d5"

out = []
def a(s): out.append(s)

def text(x, y, s, cls="t", anchor="start", extra=""):
    a(f'<text x="{x}" y="{y}" class="{cls}" text-anchor="{anchor}" {extra}>{escape(s)}</text>')

def box(x, y, w, h, cls="box", rx=12):
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" class="{cls}"/>')

def chip(x, y, s, cls="chip", tcls="ct", pad=9, h=24, w=None):
    w = w or int(len(s) * 6.7 + pad * 2)
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{h/2}" class="{cls}"/>')
    text(x + w / 2, y + h / 2 + 4.3, s, tcls, "middle")
    return w

def arrow(x1, y1, x2, y2, cls="ln", label=None, lx=None, ly=None):
    a(f'<path d="M{x1} {y1} L{x2} {y2}" class="{cls}" marker-end="url(#arr)"/>')
    if label:
        text(lx if lx is not None else (x1 + x2) / 2 + 6, ly if ly is not None else (y1 + y2) / 2, label, "lbl")

def path(d, cls="ln", end=True):
    a(f'<path d="{d}" class="{cls}" {"marker-end=" + chr(34) + "url(#arr)" + chr(34) if end else ""}/>')

a(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="Segoe UI, Nirmala UI, Noto Sans, Arial, sans-serif">')
a("<title>Tareekh system architecture</title>")
a(f"""<defs>
<marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{INK}"/></marker>
<marker id="arrs" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{STAMP}"/></marker>
<style>
.box{{fill:#fff;stroke:{LINE};stroke-width:1.4}}
.band{{fill:{STAMP};}}
.chan{{fill:#fff;stroke:{STAMP};stroke-width:1.6}}
.core{{fill:{STAMP_SOFT};stroke:{STAMP};stroke-width:1.2}}
.svc{{fill:#fff;stroke:{STAMP};stroke-width:1.2}}
.floor{{fill:{SEAL_SOFT};stroke:{SEAL};stroke-width:1}}
.new{{fill:{AMBER_SOFT};stroke:{AMBER};stroke-width:1.2}}
.db{{fill:#fff;stroke:{INK};stroke-width:1.4}}
.chip{{fill:#fff;stroke:{LINE};stroke-width:1}}
.chipc{{fill:{STAMP_SOFT};stroke:none}}
.chipn{{fill:{AMBER_SOFT};stroke:{AMBER};stroke-width:1}}
.chipf{{fill:{SEAL_SOFT};stroke:none}}
.step{{fill:#fff;stroke:{STAMP};stroke-width:1.3}}
.h1{{font-size:30px;font-weight:700;fill:{INK}}}
.sub{{font-size:14px;fill:{MUTED}}}
.sec{{font-size:12.5px;font-weight:700;fill:{STAMP};letter-spacing:1.2px}}
.h{{font-size:16px;font-weight:700;fill:{INK}}}
.hw{{font-size:16px;font-weight:700;fill:#fff}}
.t{{font-size:12.6px;fill:{INK}}}
.ts{{font-size:11.8px;fill:{INK}}}
.hs{{font-size:14.5px;font-weight:700;fill:{INK}}}
.tw{{font-size:12.6px;fill:#e9f3f2}}
.s{{font-size:11.6px;fill:{MUTED}}}
.ct{{font-size:11.4px;fill:{INK}}}
.n{{font-size:11px;font-weight:700;fill:#fff}}
.lbl{{font-size:11.4px;fill:{STAMP};font-weight:600}}
.ok{{font-size:11.6px;fill:{SEAL};font-weight:600}}
.am{{font-size:11.6px;fill:{AMBER};font-weight:600}}
.ln{{stroke:{INK};stroke-width:1.3;fill:none}}
.lns{{stroke:{STAMP};stroke-width:1.3;fill:none;stroke-dasharray:5 4}}
</style></defs>""")
a(f'<rect width="{W}" height="{H}" fill="{PAPER}"/>')

# ---------------------------------------------------------------- header
text(40, 52, "Tareekh  तारीख़  — how the whole system fits together", "h1")
text(40, 76, "Voice-first court-case companion · 10 Indian languages · Next.js 16 on Vercel (hnd1) · Supabase Postgres (Tokyo) · free model ladder · works with no keys via docker compose up", "sub")

# ---------------------------------------------------------------- channels
text(40, 112, "PEOPLE AND CHANNELS", "sec")
chans = [
    ("Web app (PWA)", ["Sign in with an ID and a name", "Ask · My cases · Case page", "A mic on every page (page commands)"]),
    ("Telegram bot", ["Voice notes, photos, buttons", "Linked to an account, Yes on both sides", "One case file across both"]),
    ("Consoles", ["Operator: chats, outbox, help queue", "Lawyer: clients, updates, reminders", "Case Watch on a button"]),
    ("Reminders", ["On Telegram, 2 days before", "And on the morning of the hearing", "Lawyer's notes and reminders"]),
]
cx = [40, 410, 780, 1150]
for (title, lines), x in zip(chans, cx):
    box(x, 124, 340, 92, "chan")
    text(x + 16, 148, title, "h")
    for i, l in enumerate(lines):
        text(x + 16, 168 + i * 17, l, "t")

# ---------------------------------------------------------------- API band
box(40, 246, 1450, 54, "band", 10)
text(58, 270, "Next.js route handlers", "hw")
text(58, 289, "request ids · rate limits · signed webhooks", "tw")
eps = ["/api/v1/turn", "/command (new)", "/account (new)", "/api/telegram", "/cases/[cnr]", "/diary · /subscribe", "/cases/mine", "/api/cron/tick", "/console · /lawyer"]
ex = 330
for e in eps:
    w = chip(ex, 261, e, "chipn" if "new" in e else "chip")
    ex += w + 8
for x in [210, 580, 950, 1320]:
    arrow(x, 216, x, 244)

# ---------------------------------------------------------------- turn service
text(40, 336, "ONE CONVERSATION TURN", "sec")
box(40, 348, 960, 262, "box")
text(58, 374, "Turn service", "h")
text(160, 374, "— the web and Telegram both call runTurn(); one turn per conversation at a time (lease)", "s")
steps = [
    ("1", "Words in", ["Speech-to-text", "ladder, or the", "photo reader"]),
    ("2", "Understand", ["Rules first ∥ the", "model ladder; the", "meaning match"]),
    ("3", "Decide", ["Dialogue policy,", "a pure state", "machine"]),
    ("4", "Act", ["Find the case, look", "it up, update diary,", "rule, reminder"]),
    ("5", "Check", ["Fact Guard +", "Advice Firewall;", "else template"]),
    ("6", "Speak", ["Text-to-speech", "ladder; browser", "voice as floor"]),
    ("7", "Save", ["Session, turn log,", "case file, timings", "and providers"]),
]
sx = 58
for i, (n, t, ls) in enumerate(steps):
    box(sx, 392, 122, 112, "step", 10)
    a(f'<circle cx="{sx+18}" cy="{410}" r="10" fill="{STAMP}"/>')
    text(sx + 18, 414, n, "n", "middle")
    text(sx + 33, 415, t, "hs")
    for j, l in enumerate(ls):
        text(sx + 11, 440 + j * 17, l, "ts")
    if i < len(steps) - 1:
        arrow(sx + 122, 448, sx + 133, 448)
    sx += 134
# what "Act" does
text(58, 530, "What “Act” can do", "t", extra='font-weight="700"')
acts = [("Find the case (CNR, names, photo)", "chipc"), ("Read back, wait for “yes”", "chipc"), ("Next date, last time, what next", "chipc"),
        ("Explain an order", "chipc"), ("Hearing-day help", "chipc"), ("Reminders", "chipc"),
        ("Case update, saved on “yes”", "chipc"), ("General rules", "chipc"), ("Advice → legal aid 15100", "chipf")]
ax, ay = 58, 542
for s, c in acts:
    w = int(len(s) * 6.3 + 18)
    if ax + w > 990:
        ax, ay = 58, ay + 30
    chip(ax, ay, s, c, w=w)
    ax += w + 8
arrow(765, 300, 765, 346)

# ---------------------------------------------------------------- services
text(1030, 336, "CASE SERVICES", "sec")
box(1030, 348, 460, 262, "box")
svcs = [
    ("Case service", "live → saved copy → sample; snapshots; what changed"),
    ("Case diary", "the person's updates laid over the record, marked theirs"),
    ("Case Watch", "on a button: re-checks cases, diffs them into events"),
    ("Outbox", "2 days before, on the day, and updates; re-checks first"),
    ("Photo reader", "reads a paper twice; speaks only what both agree on"),
    ("Name search (new)", "party names in the court records, read back to pick"),
    ("Lawyers (new)", "clients by consent, updates the client accepts"),
    ("Link · Insights · Usage", "web↔Telegram, typical durations, free-quota meter"),
]
yy = 372
for name, desc in svcs:
    if name:
        text(1046, yy, name, "t", extra=f'font-weight="700"{" fill=" + chr(34) + AMBER + chr(34) if "new" in name else ""}')
    text(1200, yy, desc, "s")
    yy += 29
arrow(1000, 470, 1028, 470)

# ---------------------------------------------------------------- core
text(40, 646, "CORE DOMAIN — PURE CODE, NO I/O, UNIT-TESTED", "sec")
box(40, 658, 1450, 128, "core")
core = [
    ("CNR decoder + court gazetteer", "“B for Bombay, double zero” → BRPT01… → Patna Civil Court"),
    ("Resolver", "cross-script phonetic match: राम प्रसाद ≈ Ram Prashad"),
    ("Lexicon + journeys", "26 court stages × 10 languages; route per case family"),
    ("Grounding", "Fact ledger → templates → Fact Guard → Advice Firewall"),
    ("Order Reader", "what an order says, in plain words (eval-gated: 0 wrong)"),
    ("Diary overlay + parser", "“aaj gawahi hui, agli tareekh 15 Jan” → a checked update"),
    ("Page commands (new)", "“remind Murugan on Friday” → read back, wait for “yes”"),
    ("NLU rules + meaning match (new)", "10 languages; bge-m3 embeddings when the rules miss"),
]
for i, (n, d) in enumerate(core):
    col, row = i % 4, i // 4
    x, y = 58 + col * 360, 686 + row * 50
    text(x, y, n, "t", extra=f'font-weight="700"{" fill=" + chr(34) + AMBER + chr(34) if "new" in n else ""}')
    text(x, y + 18, d, "s")
arrow(520, 610, 520, 656)
arrow(1260, 610, 1260, 656)

# ---------------------------------------------------------------- ladders
text(40, 822, "PROVIDER LADDERS — EVERY STEP HAS A CIRCUIT BREAKER; SPEECH ASKS THE NEXT ONE AFTER A QUIET SPELL; THE GREEN FLOOR IS FREE AND ALWAYS THERE", "sec")
ladders = [
    ("Speech-to-text", ["Wispr Flow", "Sarvam", "Bhashini", "ElevenLabs"], "Browser speech"),
    ("Language model", ["Gemma 4, Cloudflare Workers AI", "Groq · Gemini · OpenRouter (free)", "Claude (Anthropic)", "switched live from the console"], "Rules + templates"),
    ("Court data", ["eCourtsIndia (CNR, names, orders)", "eCourts partner API", "Firecrawl (eCourts)", "Saved copy (Postgres)"], "Sample cases"),
    ("Text-to-speech", ["Audio cache", "Sarvam", "Bhashini", "ElevenLabs"], "Browser voice"),
    ("Messaging", ["Telegram Bot API"], "Simulated outbox"),
]
lw = 278
for i, (t, steps_, floor) in enumerate(ladders):
    x = 40 + i * (lw + 15)
    box(x, 834, lw, 150, "box")
    text(x + 14, 858, t, "h")
    for j, s in enumerate(steps_):
        if t == "Language model" and j >= 3:
            text(x + 14, 882 + j * 18, s, "s")
        else:
            text(x + 14, 880 + j * 17, f"{j+1}.  {s}", "t")
    box(x + 10, 944, lw - 20, 28, "floor", 8)
    text(x + 22, 963, f"floor:  {floor}", "ok")
arrow(1395, 786, 1395, 832)

# ---------------------------------------------------------------- data + scheduler
text(40, 1018, "DATA AND SCHEDULE", "sec")
box(40, 1030, 1010, 126, "db")
text(58, 1054, "Supabase Postgres (Tokyo) · TLS pooler · row-level security on", "h")
text(58, 1074, "No .env? the same schema runs on SQLite in Docker", "s")
tables = ["sessions", "turns", "people", "cases", "case_snapshots", "case_events", "subscriptions", "outbox", "case_file", "case_diary", "my_cases", "session_links", "link_codes",
          "photo_readings", "audio_cache", "leases", "usage_daily", "assist_requests", "users (new)", "user_telegram (new)", "case_stories (new)", "lawyers (new)", "lawyer_clients (new)", "provider_switches (new)"]
tx, ty = 58, 1084
for t in tables:
    w = int(len(t) * 6.0 + 14)
    if tx + w > 1040:
        tx, ty = 58, ty + 24
    chip(tx, ty, t, "chipn" if "new" in t else "chip", w=w, h=20)
    tx += w + 6

box(1070, 1030, 420, 126, "svc")
text(1086, 1054, "Every minute: Supabase pg_cron", "h")
text(1086, 1076, "→ POST /api/cron/tick (Bearer secret)", "t")
text(1086, 1096, "→ send due messages (outbox)", "t")
text(1086, 1116, "→ cleanup (Case Watch runs from its button)", "t")
text(1086, 1138, "Vercel daily cron as a backup", "s")

# return path: reminders back to people
path(f"M1490 1090 L1540 1090 L1540 170 L1492 170", "lns", end=False)
a(f'<path d="M1540 170 L1493 170" class="lns" marker-end="url(#arrs)"/>')
text(1552, 560, "reminders and updates go back out to people", "lbl", extra='transform="rotate(90 1552 560)"')
arrow(1280, 1030, 1280, 986)
arrow(765, 984, 765, 1028)

# ---------------------------------------------------------------- legend
lx = 1070
chip(lx, 92, "new in this release", "chipn", w=130)
chip(lx + 138, 92, "free floor", "chipf", "ct", w=80)
chip(lx + 226, 92, "pure core", "chipc", w=80)

a("</svg>")
open(sys.argv[1], "w", encoding="utf-8").write("\n".join(out))
print("ok", len(out))
