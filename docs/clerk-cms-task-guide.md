# Town of Wiley — Clerk CMS task guide

Step-by-step directions for every website update you can do on **https://townofwiley.gov/admin**.

**Who this is for:** Town Clerk / Deputy Clerk (and other Staff).
**What you need:** a Town staff account. You do **not** need AWS or Amplify Studio.

Admin screens are **English only**. The public site stays bilingual — fill Spanish fields when the form shows them.

---

## Start here (every time)

### Sign in

1. Open **https://townofwiley.gov/admin/login**
2. Enter your Town staff email and password
3. You should land on **https://townofwiley.gov/admin** and see task cards

Forgot password? Use **Forgot password?** on the sign-in page. Still stuck? Call Town Hall **(719) 829-4974**.

### The same five steps after every change

1. Finish the task steps below and click **Save** / **Save to website**
2. Wait about **one minute** if the public page still looks old
3. Click **See on website** (or open the public page listed for that task)
4. Hard-refresh: **Ctrl+Shift+R** (Windows) or **Cmd+Shift+R** (Mac)
5. Read it like a resident — spelling, dates, phone links

### Bookmarks

| Page                 | Address                             |
| -------------------- | ----------------------------------- |
| Staff sign-in        | https://townofwiley.gov/admin/login |
| Task list (editor)   | https://townofwiley.gov/admin       |
| Public homepage      | https://townofwiley.gov             |
| News                 | https://townofwiley.gov/news        |
| Meetings             | https://townofwiley.gov/meetings    |
| Contact / leadership | https://townofwiley.gov/contact     |

---

## Task index

| I want to…                            | Task card on `/admin`                 | Check on              |
| ------------------------------------- | ------------------------------------- | --------------------- |
| Post a short notice                   | Post news or notice                   | `/news`               |
| Publish a newsletter PDF              | Post news or notice                   | `/news`               |
| Add a council meeting                 | Add meeting or event                  | `/meetings`           |
| Attach agenda / minutes PDF           | Upload meeting agenda or minutes      | `/meetings`           |
| Change homepage photo or welcome text | Change homepage photo or welcome text | `/`                   |
| Change Contact page names / emails    | Update the Contact page               | `/contact`            |
| Edit “How do I…” cards                | Edit homepage How do I… cards         | `/`                   |
| Update businesses                     | Update business directory             | `/businesses`         |
| Add a newspaper / outside story link  | Add outside news link                 | `/news`               |
| Show or hide the emergency strip      | Turn on emergency banner              | `/`                   |
| Change menu labels / headings         | Change menu labels and page headings  | `/`                   |
| Approve community calendar events     | Manage community calendar             | `/meetings#community` |

---

## 1. Post a short notice

**Use for:** closures, reminders, utility updates, short bulletins.
**Public page:** https://townofwiley.gov/news → **Current Wiley Updates**

1. On `/admin`, open **Post news or notice** → **Edit content**
2. Click **Create** (or open an existing notice to edit)
3. Fill **Notice headline** — clear headline (not ALL CAPS)
4. Fill **Notice message** (required) — what happened, who is affected, when, who to call
   If save says this field is required, type the message in the large text box before saving.
5. Set **Notice type** to **Short notice (bulletin)** (or leave blank if that is the default)
6. Set **Date shown on the notice**
7. Set **Publish status** to **Published**
8. Turn **Show on website** **on**
9. Optional: set **Sort order** (lower number = higher on the list; use `1`–`3` for urgent)
10. Optional: **Optional photo or web page** — must start with `https://` (or leave blank)
11. Click **Save to website**
12. **See on website** → hard-refresh `/news` → confirm the notice

**Hide later:** open the same row → turn **Show on website** **off** → save. Prefer that over deleting.

---

## 2. Publish a town newsletter (PDF)

**Use for:** the long “Newsletter from Town Hall” block on `/news`.
**Public page:** https://townofwiley.gov/news

1. On `/admin`, open **Post news or notice** → **Edit content**
2. Create a new row (or edit the current issue)
3. Fill **Notice headline** (for example `December Newsletter`)
4. Set **Notice type** to **Newsletter (PDF on /news)**
5. Under **Newsletter PDF file**, click **Choose PDF** and select the file
   (or paste a storage code IT gave you, starting with `documents/newsletter/`)
6. Optional: add a one-line **Notice message** summary (residents mainly read the PDF)
7. Set **Publish status** to **Published**, confirm the date, and turn **Show on website** **on**
8. Click **Save to website**
9. Hard-refresh `/news` → confirm the PDF under **Newsletter from Town Hall**

**Tip:** When you publish a new issue, turn **Show on website** **off** on the old newsletter so only the latest is featured.

---

## 3. Add a meeting or event

**Use for:** City Council, hearings, and other official calendar items.
**Public page:** https://townofwiley.gov/meetings

1. On `/admin`, open **Add meeting or event** → **Edit content**
2. Click **Create** (or open an existing meeting)
3. Fill **Title** (for example `City Council Meeting - December`)
4. Set **Start** with the date/time picker
5. Optional: **End**, **Location** (for example `Wiley Town Hall, 304 Main Street`), **Description**
6. Turn **Active** **on**
7. Click **Save**
8. Hard-refresh `/meetings` → confirm the meeting appears

**Next:** attach the agenda PDF with task **4** so **View agenda** opens the file.

**Cancel a meeting:** open it → turn **Active** **off** → save.

---

## 4. Upload meeting agenda or minutes (PDF)

**Use for:** agenda packets and approved minutes on `/meetings`.
**Public page:** https://townofwiley.gov/meetings (meeting row + **Search agendas and approved minutes**)

1. Make sure the meeting exists first (**Add meeting or event**)
2. On `/admin`, open **Upload meeting agenda or minutes** → **Open upload form**
   (or scroll to **Document publishing**)
3. Choose the **meeting** from the list
4. Choose the **PDF** from your computer
5. Click **Upload and publish**
6. Hard-refresh `/meetings`
7. Click **View agenda** on that meeting row — the PDF should open
8. Confirm the file also appears in the searchable archive at the bottom

**If View agenda says not available yet:** the PDF is not linked to that meeting — repeat steps 3–5.

**Do not** use this for budgets, ordinances, or FOIA packets. Residents request those by emailing **clerk@townofwiley.gov**.

---

## 5. Change homepage photo or welcome text

**Use for:** the large hero photo and welcome wording on the homepage.
**Public page:** https://townofwiley.gov/

1. On `/admin`, open **Change homepage photo or welcome text** → **Edit content**
2. To change the photo: under **Homepage hero photo**, click **Choose photo from this computer** (JPG, PNG, or WebP)
3. Wait for upload / preview
4. Optional text fields you may update:
   - **Hero title**, **Hero message**, **Hero eyebrow**
   - **Welcome heading**, **Welcome body**
5. Click **Save**
6. Hard-refresh the homepage and confirm

**Back to the default photo:** clear **Homepage hero photo** and save.

---

## 6. Update the Contact page

**Use for:** Town Hall staff names, emails, Mayor & Trustees.
**Public page:** https://townofwiley.gov/contact

1. On `/admin`, open **Update the Contact page** → **Choose what to change**
2. Pick only the part you need:
   - Town Hall visit info
   - Town Administration names
   - Staff emails
   - Note under Town Administration
   - Mayor and Trustees
3. Edit the existing row — **do not add a duplicate** unless the person is missing entirely
4. For names, use one clear line, for example: `Deputy City Clerk - Paige Lindo`
5. Add **Spanish line** when the form shows it
6. Click **Save**
7. Hard-refresh `/contact` (and `/contact#leadership` for elected officials)

**Important:** do not invent new system IDs for Clerk / Superintendent contact rows. Edit the existing cards. Call IT if a row is missing.

---

## 7. Edit homepage “How do I…” cards

**Use for:** the Quick Tasks / How do I… shortcuts on the homepage.
**Public page:** https://townofwiley.gov/

1. On `/admin`, open **Edit homepage How do I… cards** → **Edit content**
2. Create or edit a card
3. Fill **Title (English)** and **Description (English)** (Spanish optional)
4. Set **Link path** (for example `/pay-bill` or `/meetings#community`)
5. Turn **Show on website** **on**
6. Drag rows to reorder if the form allows
7. Save → hard-refresh the homepage

---

## 8. Update the business directory

**Use for:** local business listings.
**Public page:** https://townofwiley.gov/businesses

1. On `/admin`, open **Update business directory** → **Edit content**
2. Click **Create** or open an existing business
3. Fill **Name**, **Phone**, **Address**
4. Optional: **Website** (`https://…`), **Description**, photo link
5. Turn **Active** **on**
6. Optional: **Display order** (lower number = higher in the list; try 10, 20, 30)
7. Save → hard-refresh `/businesses`

---

## 9. Add an outside news link

**Use for:** newspaper or regional stories about Wiley / Prowers County.
**Public page:** https://townofwiley.gov/news → **Stories mentioning Wiley or Prowers County**

1. On `/admin`, open **Add outside news link** → **Edit content**
2. Click **Create**
3. Fill **Title**, **URL** (`https://…`), and **Source** (publication name)
4. Turn **Active** **on**
5. Save → hard-refresh `/news`

---

## 10. Turn the emergency banner on or off

**Use for:** urgent homepage strip (outage, closure, road hazard).
**Public page:** https://townofwiley.gov/ (top of page)

### Turn on

1. On `/admin`, open **Turn on emergency banner** → **Edit content**
2. Open the existing banner row (reuse it — usually one is enough)
3. Turn **Enabled** **on**
4. Fill **Label** (short tag, for example `Water Outage`)
5. Fill **Title** and **Detail**
6. Optional button: **Link label** + **Link address** (`https://…` or `tel:+17198294974`)
7. Save → hard-refresh the homepage

### Turn off

1. Open the same banner row
2. Turn **Enabled** **off**
3. Save → confirm the strip is gone

**Always turn it off when the event is over** so residents keep trusting future alerts.

---

## 11. Change menu labels and page headings

**Use for:** menu names and some section headings (including How do I… labels).
**Public page:** usually the homepage or the page that shows that label

1. On `/admin`, open **Change menu labels and page headings** → **Edit content**
2. Pick which text to change from the list
3. Fill **English text** (required) and **Spanish text** when needed
4. Turn **Use this text on the live website** / **Active** **on**
5. Save → hard-refresh the public page

If the form says it cannot list items or asks you to sign in again, sign out and back in. If only this task fails, call IT.

---

## 12. Manage community calendar

**Use for:** resident-submitted yard sales, school events, fundraisers.
**Public page:** https://townofwiley.gov/meetings#community

1. On `/admin`, open **Manage community calendar** → **Edit content**
2. Filter by **Pending** to review submissions
3. **Approve** to publish, or **Reject** to keep it off the public calendar
4. Use **Add event** to create a listing yourself when needed
5. Hard-refresh `/meetings#community` to confirm

---

## If the public page still looks old

1. Wait about one minute after save
2. Hard-refresh again (**Ctrl+Shift+R** / **Cmd+Shift+R**)
3. On `/admin`, click **Force Refresh Live CMS Content**
4. Open **See on website** and check again
5. Still wrong? Call Town Hall **(719) 829-4974**

---

## Writing tips (notices)

Good titles:

- `Water service interruption on Main Street`
- `Town Hall closing early Friday, December 12`

Avoid:

- ALL CAPS
- Vague titles like `Update` or `Important notice`

Every notice detail should answer:

1. What happened?
2. Who is affected?
3. When does it start and end?
4. Who do residents call?

---

## Help

| Need               | Contact                                              |
| ------------------ | ---------------------------------------------------- |
| Phone              | (719) 829-4974                                       |
| Clerk email        | clerk@townofwiley.gov                                |
| Practice checklist | [paige-cms-onboarding.md](./paige-cms-onboarding.md) |
| One-page desk card | [clerk-desk-reference.md](./clerk-desk-reference.md) |
| Longer / IT detail | [CLERK-CMS-GUIDE.md](./CLERK-CMS-GUIDE.md)           |
