# CMS activity: Verify AppSync and live content

Use this checklist when onboarding staff, after AWS changes, or if the public site shows **bundled fallback** text instead of live content.

**Production CMS:** Town account AppSync `okoh3v23ord33kuggsg3p5n4sm` (`townofwiley-cms`) — see [`infrastructure/gen1-production-bindings.json`](../infrastructure/gen1-production-bindings.json). Legacy Amplify Gen 1 API `j7b2…` does **not** serve townofwiley.gov.

## Prerequisites

- Staff can sign in at https://townofwiley.gov/admin (Cognito **Staff** group on pool `us-east-2_bHk9UcenK`).
- IT can open the **AppSync Queries** console for API `okoh3v23ord33kuggsg3p5n4sm`.

## Steps (about 5 minutes)

### 1. Confirm AppSync console opens

1. Open `/admin` and expand **Advanced (IT)**, or use:
   [AppSync Queries — okoh3v23ord33kuggsg3p5n4sm](https://us-east-2.console.aws.amazon.com/appsync/home?region=us-east-2#/okoh3v23ord33kuggsg3p5n4sm/v1/queries) (**Open content editor** link in Content inventory)
2. Confirm models **SiteSettings**, **Announcement**, **OfficialContact**, **PublicDocument**, and **SiteCopy** appear in the schema explorer.

**If access is denied:** IT must fix IAM (see [CMS-STUDIO-OPERATIONS-CHECKLIST.md](./CMS-STUDIO-OPERATIONS-CHECKLIST.md)).

### 2. Confirm you can read live records (no edit required)

1. Open **SiteSettings** and confirm at least one record exists with expected town/hero fields.
2. Open **OfficialContact** and confirm rows exist whose **`id`** is exactly `town-information`, `city-clerk`, and `town-superintendent` (see [CMS-MODEL-ROUTE-MATRIX.md](./CMS-MODEL-ROUTE-MATRIX.md)).
3. Open **SiteCopy** and confirm `listSiteCopies` returns rows (at least `topTasksKicker` / `topTasksHeading` when seeded).
4. Optionally open **Announcement** or **PublicDocument** and confirm lists load without errors.

### 3. Confirm the public website can reach AppSync

1. Open [https://townofwiley.gov/admin](https://townofwiley.gov/admin).
2. In **CMS Connection Status**, click **Test CMS Connection**.
3. Expect status **Connected**.

**If connection fails:** verify GitHub/user secrets (`APPSYNC_CMS_*`), run `npm run generate:runtime-config:strict`, redeploy static site, then `npm run verify:runtime-config-cms`. IT follows [CMS-STUDIO-OPERATIONS-CHECKLIST.md](./CMS-STUDIO-OPERATIONS-CHECKLIST.md).

### 4. Confirm runtime config matches Town CMS SSOT

```bash
source scripts/agent-aws-env.sh
npm run verify:runtime-config-cms
curl -s https://townofwiley.gov/runtime-config.js | grep -A5 'appSync'
```

Expect endpoint host `g6p4g3eyqjhmpctbbvtduj3h7m.appsync-api.us-east-2.amazonaws.com`.

### 5. Optional public spot-check

After `/admin` looks healthy, open the homepage and one other route (e.g. **/news**) and confirm recent CMS edits appear after a normal refresh.

## Record outcome

- Date: **___**
- AppSync Queries reachable: Yes / No
- `/admin` Test CMS Connection: Connected / Failed
- Notes: **___**

## Related documents

- [CMS-STUDIO-OPERATIONS-CHECKLIST.md](./CMS-STUDIO-OPERATIONS-CHECKLIST.md)
- [CMS-MODEL-ROUTE-MATRIX.md](./CMS-MODEL-ROUTE-MATRIX.md)
- [CLERK-CMS-GUIDE.md](./CLERK-CMS-GUIDE.md)
- [sitecopy-staff-appsync-auth.md](./sitecopy-staff-appsync-auth.md)
- [gen2-decommissioned.md](./gen2-decommissioned.md)
