<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/mark-dark.svg">
  <img src="public/brand/mark-light.svg" width="72" height="72" alt="Outlay logo: a credit card with a gold chip on a blue tile">
</picture>

# Outlay

*by [Ankit Kumar Mishra](https://ankitkumarmishra.is-a.dev)*

**Your statements, reconciled. Every month.**

Expense tracker, validator and analyser for Indian credit card statements.

Banks email a password-protected PDF every month. Outlay derives that password from the cardholder profile, opens the file in memory, extracts the transactions, reconciles the computed totals against the totals printed on the statement, flags fee and anomaly lines, and turns the result into spend analytics across every card.

Scope is narrow on purpose: credit card statements only. Not budgeting, not net worth, not account aggregation.

---

## A look at it

**The dashboard.** Pick a statement month and every card lines up by what it still owes, settled bills carry a stamp, and the headline figures show how the total due is made up.

<p align="center">
  <img src="docs/screenshots/dashboard.png" width="900" alt="Dashboard for December: twelve cards with the one due first shown as a card and the rest ranked by what they still owe, total due as spends less refunds plus anything carried over, a bills panel with five of eight settled and three due soon, how the bill built up and the category split">
</p>

**AI that shows its work.** Reading a batch of statements, whether dropped in or pulled from email, scans each card as it is identified. Saving sends only merchant names to the model, never amounts or card details, and every card in the batch is scanned in turn, in its own design and with your name on it, while the categories are refined. The same review runs from the Transactions page across every card it covers.

<p align="center">
  <img src="docs/screenshots/ai-review.gif" width="600" alt="Importing five statements: each card is scanned as its statement is read, then the AI review cycles the five cards in their own designs to the front while merchant names are read through its three stages">
</p>

**What changed.** Each category with its last six months on its own scale, this month's spend and the move from last month.

<p align="center">
  <img src="docs/screenshots/changes.png" width="900" alt="What changed: one row per category with six months of bars, the November spend and the change from October in rupees and percent, rising in red and falling in green">
</p>

**Over time.** Billed spend by month, the subscriptions that repeat, and where the money went month by month. Pick a category to see it on its own scale.

<p align="center">
  <img src="docs/screenshots/trends.png" width="900" alt="Over time: a spend trend by statement month, the recurring subscriptions with when each is next due, and a line per category since tracking began">
</p>

**Card ranking.** Every card ranked by what it spent over the last 3, 6 or 12 months, with one cell per statement month. Arrows show how far a card moved once the latest month came in, and months scroll sideways only when they don't fit.

<p align="center">
  <img src="docs/screenshots/ranking.png" width="720" alt="Card ranking over the last 12 months: eight cards with their thumbnails, a shaded cell per statement month from September to December, the total and share for each, and green and red arrows beside cards that moved up or down a place">
</p>

**Rewards.** Pick what you're buying, or just type it, and every card is ranked by the value it gives back, with caps and the spend that still earns the full rate. Gemini keeps the reward rules and current offers up to date, and suggests lifetime-free cards that fill the gaps in your wallet. Rules that change on a known date switch over on that day.

<p align="center">
  <img src="docs/screenshots/rewards.png" width="900" alt="Rewards page: a search box with example purchases, a grid of spend categories with online shopping picked, cards ranked by value back with notes and caps, the best card per category at a glance, and suggested cards to add tagged lifetime free or with their yearly fee">
</p>

**The calendar.** Daily spend and every bill due on one grid. Amber is due, green is settled, and a ring marks a date that is only partly settled.

<p align="center">
  <img src="docs/screenshots/calendar.png" width="900" alt="Calendar for November: spend shaded on the dates money went out with bank tags for the cards used, and the highest spend date, dates with spend and average per spend date below">
</p>

**A statement, verified.** Twelve checks run before anything is saved, and the result is stored with the statement. Fees get flagged rather than buried. Every category is a dropdown, so a wrong guess takes one click to fix.

<p align="center">
  <img src="docs/screenshots/statement.png" width="900" alt="Statement detail: spends, credits, total due and due date, eight verification checks all passed, then the transaction list with a colour-coded category dropdown on every row">
</p>

**Every transaction, one page.** Filter by statement month, card, statement, category or text, and correct a category inline. Or have AI re-sort a statement month, or the whole history, and review every change before it lands.

<p align="center">
  <img src="docs/screenshots/transactions.png" width="900" alt="Transactions page: a statement month picker, filters for spends or credits, card, statement and category, the AI recategorise button, and every transaction across every card with a line between dates">
</p>

**Statements.** Grouped by statement month, each one stamped settled or showing what is still due.

<p align="center">
  <img src="docs/screenshots/statements.png" width="900" alt="Statement list for November: eight statements with their amounts, a settled stamp on the ones paid and an overdue label on the rest">
</p>

**Import, by upload or by email.** Drop a month of PDFs at once, or let statements arrive by themselves from Gmail. Either way each one is unlocked, read and matched to a card, and nothing is written until you approve it. Email sync is set up as a short guided wizard, from a main or a spare Gmail account.

<p align="center">
  <img src="docs/screenshots/email-sync.png" width="720" alt="Email sync setup: a choice between the main Gmail account and a spare one, a progress bar, and the current step with copyable search and label boxes">
</p>

Once connected, the card shows when Gmail last checked, when it checks next and what is waiting. If you can't wait, four illustrated steps run the script by hand, and the last one checks and tells you what arrived.

<p align="center">
  <img src="docs/screenshots/email-sync-on.png" width="720" alt="Email sync is on: last checked and next check on one row, last statement and two to review on the next, with four illustrated steps to run a check now, ending in a Check for new statements button">
</p>

**Settings.** The name and date of birth that unlock statements, any password patterns you teach it, and your cards, all encrypted. Each card can be marked paid or lifetime free, and the counts sit beside the card total.

<p align="center">
  <img src="docs/screenshots/settings.png" width="900" alt="Settings: the account, the statement identity with a masked date of birth, password patterns, and eleven cards in the chosen order with a paid or lifetime free label beside each and the counts next to the card total">
</p>

The landing page runs this whole dashboard on invented cards and invented spend, so you can try it before signing up.

---

## Get started in easy steps

For anyone using the hosted instance. No install, nothing to run.

1. **Ask Ankit for an invite code.** [Email](mailto:akmishra5514@gmail.com) or [LinkedIn](https://www.linkedin.com/in/ankitkumarmishra/). Registration is invite only, so there is no open signup form on the public URL.
2. **Look around first.** The landing page is a working dashboard on sample data. Click a card, change the range, hover a day in the calendar.
3. **Create your account.** Email, a password of at least ten characters, and the invite code.
4. **Enter your name and date of birth exactly as they appear on the statement.** These two values derive your PDF passwords and are the only reason Outlay asks for them. Both are encrypted under a key unique to your account.
5. **Add your cards, or skip it.** Add each card by issuer, name and last four digits, or add nothing and let the first upload identify them for you.
6. **Upload a month of statements at once, or turn on email sync.** Each PDF is unlocked, read, and matched to a card from its own text. Anything it cannot match waits for you rather than being guessed. With email sync, a small script in your own Gmail sends new statements to the Import page twice a day.
7. **Review, then save.** Nothing is written until you approve the batch. Read the verification panel on each statement first: a checksum mismatch means the file was only partly read.
8. **Fix anything the parser got wrong.** Correct an amount, delete a row that was never a transaction, or change a category from the dropdown. The totals and the checks recalculate on every edit.
9. **Mark bills settled as you pay them.** From the dashboard, the calendar, the statement list or the statement itself. A statement with nothing owed settles itself.
10. **Read the dashboard.** Spend by card, category and month across five ranges, a calendar carrying both daily spend and payment due dates, and a bills panel showing how much of the current cycle is still outstanding.

Sessions lock after fifteen idle minutes. Settings holds a full JSON export and a wipe gated on a typed confirmation phrase.

## What it does

| Area | Capability |
| --- | --- |
| **Unlock** | Fourteen password patterns derived from the cardholder profile, plus templates learned from any password you type once |
| **Extract** | Deterministic heuristic parser, no network, same result every time |
| **Verify** | Twelve checks per statement, including computed totals against the totals the bank printed |
| **Correct** | Edit an amount, delete a mis-read row, change a category. Totals and checks recalculate on every edit |
| **Categorise** | Rule-based on the merchant string, editable everywhere, with an optional AI review capped at two runs per card per month |
| **Recurring** | Same merchant, same amount, steady cycle, detected across statements and costed per year |
| **Settle** | Per-statement due, overdue and settled status, with the dashboard counting the current cycle |
| **Analyse** | Spend by card, category and month across five ranges, plus a spend-and-dues calendar |
| **Rank** | Cards ranked by spend over the last 3, 6 or 12 statement months, with how far each moved in the latest month |
| **Rewards** | Best card for a purchase by value back, with caps and dated rule changes; Gemini refreshes rules and offers, and suggests lifetime-free cards, all on a daily quota |
| **Browse** | Every transaction across every card on one page, filtered by card, statement, category, type or text |
| **Email sync** | A Google Apps Script in the user's own Gmail posts labelled statement PDFs twice a day; they wait encrypted for review |
| **Export** | Full JSON export, and a wipe gated on a typed confirmation phrase |

## The pipeline, end to end

```
PDF (browser)
  -> proxy: session check, same-origin check
  -> /api/statements/parse
       unlock    pdf.js, candidate passwords, in memory only
       extract   heuristic parser, no network
       validate  12 checks, including totals vs the printed figures
  -> review in the UI, nothing persisted yet
  -> POST /api/statements
       transaction rows + statement metadata + the check record
  -> Postgres
```

The uploaded file exists only for the duration of the parse request. Nothing is written to disk, and only rows you approve are persisted. Statements that arrive by email take one extra hop first, described below, and then enter this same pipeline from the review list.

## Statements by email

Outlay never signs in to Gmail and never asks for a Gmail password. Instead, setup generates a Google Apps Script that the user pastes into their own Gmail account, so the code that reads mail runs under Google's permission prompt, in an account the user controls.

```
Bank email -> Gmail filter adds the label Outlay/Received
  -> Apps Script (time-based trigger, around midnight and noon)
       search   label:outlay-received -label:outlay-processed has:attachment newer_than:60d
       POST     /api/inbound   Bearer token, base64 PDF, subject, sender, date
       label    Outlay/Processed, so the thread is never sent twice
       POST     /api/inbound   {checked: true}, the "last checked" heartbeat
  -> inbox_files row, PDF and context encrypted, status pending
  -> Import page review list -> /api/statements/parse -> approve -> saved
```

**Two ways to set it up.** In the main account the script runs where the statements already land. In the spare account, a Gmail filter in the main account forwards only statement emails, and the script runs in an account that contains nothing else. The script needs Gmail's full mail scope either way, because Apps Script offers nothing narrower, so the spare account limits what that scope can ever reach.

**The token.** `POST /api/email-import` creates a 32-byte random token with the prefix `outlaybyakm_`. It is shown once, filled into the script, and stored only as a SHA-256 hash. It can add PDFs to the review list and report a check, nothing else. Turning sync off deletes it, so the script is refused from then on.

**The inbound endpoint** is public but strict, in this order: a valid token, then a 3 MB size cap (413), then the `%PDF-` magic bytes (415), then rate limits of 30 files an hour and 50 waiting (429). Each file is hashed with SHA-256 and inserted with `ON CONFLICT (user_id, sha256) DO NOTHING`, so the same statement forwarded twice, or re-sent after a relabel, is stored once. Logs carry no names, subjects or amounts.

**While it waits.** The filename, the PDF bytes and the email context (subject, original sender and date, extracted from the forwarded header when a statement was forwarded by hand) are each sealed with the account's AES-256-GCM key. When a file is imported or dismissed those columns are set to NULL; only the hash survives, to skip repeats.

**Freshness.** The script reports in at the end of every run, so the Import page can show when Gmail last checked and the next window. The page refreshes when the user comes back to the tab, and tells the nav only when the waiting count actually changes, so nothing else refetches for nothing. A run by hand ends with the user pressing Check for new statements. The page then checks the status every 5 seconds for up to a minute, and when the check-in time moves it reports how many new statements arrived, or that nothing was new.

## Fourteen candidates, one that works

There is no password vault to seed. Statement passwords are derived at upload time from the cardholder name, date of birth and optional last four digits, tried in an order the issuer registry specifies.

| Pattern | Candidate for Ishaan Verma, 17/04/1993, card 1920 | Issuers that prefer it |
|---|---|---|
| `NAME4+DDMM` | `ISHA1704` | HDFC, Axis, IDFC, IndusInd, YES, RBL |
| `name4+ddmm` | `isha1704` | ICICI |
| `DDMMYYYY` | `17041993` | SBI Card, HSBC |
| `NAME4+DDMMYYYY` | `ISHA17041993` | fallback |
| `last4+DDMM` | `19201704` | card-number schemes |

Nine further permutations are tried after the preferred ones, deduplicated. The candidate that opens the file is encrypted and stored against that card, so subsequent months open on the first attempt. Issuers using a CRN or another scheme fall back to a single manual entry, remembered the same way.

If none of the built-in combinations fits, the password you type once is decomposed against your own name, date of birth and card digits, and the resulting template is saved to your profile and tried first from then on. A statement locked with `VERM1704` becomes `{SURN4U}{DD}{MM}`, so the next card at that issuer opens without being asked. Settings also has a builder that assembles the same templates from plain-English pieces with a live preview.

Candidates never leave the process. They are not logged, not returned in any response, and not written anywhere in plaintext.

## Upload is a batch, not a file

The upload screen takes any number of PDFs at once. Each file is read independently, so one failure never blocks the rest, and every file lands in one of five states before anything is written:

| State | Meaning |
|---|---|
| Ready | Parsed, and the card was identified from the statement |
| Card needed | Parsed, but no card in the wallet matches. Offers to create it from what was read |
| Password needed | Protected, and no derived candidate opened it. Takes a password inline |
| Not a statement | Too few statement markers and no transactions, so it is rejected |
| Failed | Unreadable file |

Card matching requires an exact last-four match when the statement prints readable digits, so a second card at the same issuer is never silently assigned. Only when no digits can be read, and the issuer has exactly one card, is that card assumed. Nothing is persisted until you press save, and mappings stay editable until then.

The endpoint takes one file and returns one result, so an automated fetcher can post to it exactly as the browser does.

## One parser, and AI only where it earns its keep

Extraction is deterministic. `heuristicParse` reads the common `DD/MM/YYYY DESCRIPTION 1,234.56 [Cr]` layout with no network access, and the twelve checks below are what prove it read the file correctly. No model is involved in getting numbers out of a statement, so an upload costs nothing and behaves the same every time.

The model is used for one thing: **rereading merchant names when the category rules get them wrong**. Rules match on substrings, so a merchant the registry has never seen lands in "Other", and an occasional one lands in the wrong bucket. That is a language problem, which is what a model is actually good at.

It is metered because it is the only thing that costs money. **Each card gets two reviews per calendar month**, counted in an `ai_usage` row. The review is taken before the model is called and handed straight back if nothing usable comes of it, so you only spend one on an answer you actually got. Only the merchant descriptions are sent, redacted first, never amounts or dates. With no key configured the feature is visibly disabled and the app makes no outbound request at all.

On upload, the whole batch goes to the model in **one call**, taking one review off each card involved. A panel then shows what changed, each pick editable, and none of it is a required step. The same engine sits behind the recheck button on a statement page.

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | public | create an account, invite code required, ten tries an hour per address |
| POST | `/api/auth/login` | public | email and password exchange for a session |
| POST | `/api/auth/session` | session | slide the idle window forward |
| POST | `/api/auth/logout` | public | clear the session and revoke every session issued before it |
| GET, POST | `/api/profile` | session | encrypted cardholder profile |
| GET, POST | `/api/cards` | session | card registry |
| PATCH, DELETE | `/api/cards/[id]` | session | rename, mark paid or lifetime free, or remove a card and its statements |
| POST | `/api/statements/parse` | session | unlock, extract, validate, return for review |
| GET, POST | `/api/statements` | session | list, persist a reviewed statement |
| GET, PATCH, DELETE | `/api/statements/[id]` | session | statement detail, settled status, delete |
| POST | `/api/statements/recategorize` | session | model re-reads every category across a batch in one call, one review off each card involved |
| POST | `/api/statements/[id]/recategorize` | session | the same for a single statement |
| GET | `/api/transactions` | session | every row, filtered by card, statement, category, type or text |
| PATCH, DELETE | `/api/transactions/[id]` | session | correct or remove a row, then re-run the statement checks |
| GET | `/api/analytics` | session | aggregates by range and card |
| GET | `/api/rewards` | session | reward rules, offers, card suggestions and quota |
| POST | `/api/rewards/refresh` | session | Gemini updates reward rules and offers |
| POST | `/api/rewards/ask` | session | which card to use for a purchase typed in plain words |
| POST | `/api/rewards/suggest` | session | cards worth adding, cached for the day |
| POST | `/api/rewards/suggest/skip` | session | never suggest a card again |
| GET, POST, DELETE | `/api/email-import` | session | email sync status, create the import token, turn off (optionally dismissing what is waiting) |
| POST | `/api/inbound` | import token | the Gmail script posts a statement PDF, or a "checked" heartbeat |
| GET | `/api/inbox` | session | statements waiting for review, with their email context |
| GET, DELETE | `/api/inbox/[id]` | session | the decrypted PDF, or mark it imported or dismissed and wipe its contents |
| GET | `/api/export` | session | full JSON export, secrets excluded |
| POST | `/api/reset` | session | wipe, gated on a confirmation phrase |

## Data model

The core tables: `profile` holds the encrypted name and date of birth, one row. `cards` holds issuer, label, optional last four digits and the encrypted statement password. `statements` holds the period, the printed totals, and the serialised check record. `transactions` holds date, description, amount, type, category and the fee and international flags, indexed on date and card. `ai_usage` holds one row per account, card and month, and is the whole of the model budget. `email_import` holds one row per account with the token hash and the last-used and last-checked times. `inbox_files` holds statements waiting from email: the encrypted filename, PDF and context, the SHA-256 hash under a unique index, and a pending, imported or dismissed status.

Storage is Postgres over `pg`, one pool per process. The schema is created on first connection inside a transaction held under an advisory lock, so concurrent cold starts cannot race each other into a duplicate table. `CREATE TABLE IF NOT EXISTS` is a no-op once a table exists, so columns added later are declared separately as `ADD COLUMN IF NOT EXISTS` and applied in the same transaction. An existing database upgrades itself on the next connection without losing rows.

## Run it locally

Needs a Postgres database. A free Neon database takes a minute to create and works locally and in production alike:

1. Sign in at [neon.tech](https://neon.tech) and create a project.
2. Open the project dashboard, click **Connect**, and copy the **pooled** connection string. It looks like `postgresql://user:password@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require`.

Any other hosted or locally installed Postgres works too. Connections to anything other than `localhost` use TLS automatically.

```bash
npm install
npm run keygen    # writes APP_ENCRYPTION_KEY and SIGNUP_INVITE_CODE into .env.local, prints the invite code
```

Add the connection string to `.env.local`:

```
DATABASE_URL=postgresql://user:password@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require
```

```bash
npm run dev -- --port 3020
```

The schema is created on first connection, so there is nothing to migrate. Create an account with the invite code the keygen printed, then enter the cardholder name and date of birth exactly as they appear on the statement. Those two values derive the passwords.

Use a separate Neon database, or a separate branch of the same project, for local work. The local `APP_ENCRYPTION_KEY` is different from the deployed one, so rows written by one deployment cannot be decrypted by the other.

## Deploy your own

Free tier end to end: Neon for the database, Vercel for the app.

Generate the two secrets, printed and not written to any file:

```bash
node -e "const c=require('node:crypto');console.log('APP_ENCRYPTION_KEY='+c.randomBytes(32).toString('hex'));console.log('SIGNUP_INVITE_CODE='+c.randomBytes(9).toString('base64url'))"
```

Set three variables in Vercel, for Production and Preview:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | the **pooled** Neon connection string |
| `APP_ENCRYPTION_KEY` | the 64 hex characters printed above |
| `SIGNUP_INVITE_CODE` | the code printed above, which is what you give people |

The app returns 503 on every route until all three are present, so a half-configured deployment never serves a login form.

`APP_ENCRYPTION_KEY` is not rotatable. Every name, date of birth, card digit and statement password is sealed under a key derived from it, so changing it after data exists makes that data permanently unreadable. Use a different key from your local one, and keep a copy somewhere safe.

`GEMINI_API_KEY` is optional. A free key from [Google AI Studio](https://aistudio.google.com/apikey) is enough; the free tier is rate-limited, and Google may use free-tier requests to improve its products.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), TypeScript, Tailwind CSS v4 |
| Database | Postgres over `pg`, no ORM |
| Auth | scrypt password hashing, HMAC-signed session cookie, no auth provider |
| Encryption | AES-256-GCM, per-account keys derived from one master key |
| PDF | pdf.js (`pdfjs-dist/legacy`), unlocked and read in memory |
| Charts | Recharts |
| Motion | Motion (motion.dev) for spring physics and layout animation, plus CSS keyframes. A card under a reading beam while the model works; the card lands and the balance runs down to nothing when a bill clears |
| Sound | Sixteen cues synthesised with the Web Audio API, no audio files: a bell chord on settle, a riffle when the deck reorders, friction when a card slides, a scan sweep around AI review. Levels were set by rendering each cue offline and measuring, so they land between -5 and -12 dBFS through a limiter. One toggle in the nav |
| AI | Google Gemini `gemini-3.5-flash-lite` (free tier) for category review only, optional, capped at two runs per card per month |
| Hosting | Vercel and Neon, both free tier |

No analytics, no telemetry, no third-party fonts or scripts. With `GEMINI_API_KEY` unset the app makes zero outbound requests.

Card faces carry no issuer logo and no payment-network mark. Those are trademarks and cannot ship under MIT. Each issuer is identified by a monogram and its own colours, and the physical realism comes from the published standards instead: ISO/IEC 7810 ID-1 geometry, ISO/IEC 7816-2 chip module proportions, and ISO/IEC 7811 magnetic stripe placement and embossing.

## Author

**Ankit Kumar Mishra**. Designed and built Outlay, end to end.

[Portfolio](https://ankitkumarmishra.is-a.dev) ·
[LinkedIn](https://www.linkedin.com/in/ankitkumarmishra/) ·
[GitHub](https://github.com/AnkitKumarMishra5)

## License

MIT. See [LICENSE](LICENSE).

Issuers are rendered as colour monograms rather than logos. Naming a bank to identify a statement is nominative use; redistributing trademarked artwork under MIT is not.
