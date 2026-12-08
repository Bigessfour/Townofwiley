# SiteCopy staff AppSync authorization (IT)

Clerks edit **SiteCopy** on `/admin` → **Edit navigation labels, headings, and Quick Tasks text**. The in-app editor calls `listSiteCopies` with **Cognito userPool** auth (`authMode: 'userPool'`). The public site reads the same model with the **API key** only.

## Live production API (Town account)

**SSOT:** [`infrastructure/gen1-production-bindings.json`](../infrastructure/gen1-production-bindings.json) and live [`https://townofwiley.gov/runtime-config.js`](https://townofwiley.gov/runtime-config.js).

| Field              | Value                                                                            |
| ------------------ | -------------------------------------------------------------------------------- |
| Account            | `818904800844` (profile `tow`)                                                   |
| API name           | `townofwiley-cms`                                                                |
| API ID             | `okoh3v23ord33kuggsg3p5n4sm`                                                     |
| GraphQL endpoint   | `https://g6p4g3eyqjhmpctbbvtduj3h7m.appsync-api.us-east-2.amazonaws.com/graphql` |
| DynamoDB suffix    | `okoh3v23ord33kuggsg3p5n4sm-NONE`                                                |
| Cognito Staff pool | `us-east-2_bHk9UcenK`                                                            |

Queries console: [AppSync Queries — okoh3…](https://us-east-2.console.aws.amazon.com/appsync/home?region=us-east-2#/okoh3v23ord33kuggsg3p5n4sm/v1/queries)

**Do not** run `npm run deploy:gen1:sitecopy` against legacy API `j7b2x3sh7rcezekekkxxiak7hi` — that API does **not** serve townofwiley.gov. SiteCopy is already on the live `okoh3…` schema.

## Required SDL auth (verified on live `okoh3…`)

- Type + `getSiteCopy` / `listSiteCopies`: `@aws_api_key` + `@aws_iam` + `@aws_cognito_user_pools`
- Mutations (`create` / `update` / `delete` SiteCopy): `@aws_iam` + `@aws_cognito_user_pools` (Staff group via Cognito; not API key)

Pipeline resolvers exist for list/get/create/update/delete SiteCopy.

## Verify with API key (public read)

```graphql
query ListSiteCopiesPublic {
  listSiteCopies(limit: 5) {
    items {
      id
      key
      valueEn
      active
    }
  }
}
```

Expect wired keys such as `topTasksKicker` and `topTasksHeading` when those rows are seeded.

## Verify with Staff JWT

In the [okoh3 Queries console](https://us-east-2.console.aws.amazon.com/appsync/home?region=us-east-2#/okoh3v23ord33kuggsg3p5n4sm/v1/queries), authenticate as a **Staff** Cognito user (userPool JWT), then run the same `listSiteCopies` query and a harmless read of mutations’ schema. Clerk saves on `/admin` use this auth mode.

If clerks see **Could not list SiteCopy** while other tasks work, check Cognito **Staff** group membership and `/admin` session — not a missing model on this API.

## Verify runtime endpoint

```bash
source scripts/agent-aws-env.sh   # profile tow → 818904800844
curl -s https://townofwiley.gov/runtime-config.js | grep -E 'g6p4g3eyqjhmpctbbvtduj3h7m|okoh3'
npm run verify:runtime-config-cms
```

## Repo contract check (no AWS credentials)

```bash
npm run verify:staff-cms-editor-models
```

Ensures every clerk-editable model (including **SiteCopy**) is listed in `infrastructure/cms-inventory.json` with `clerkEditorModel: true` and `staffUserPoolCrud: true`.

## Legacy note

`scripts/deploy-gen1-sitecopy-model.py` and `scripts/export-appsync-schema.py` still default to the retired Amplify Gen 1 API id `j7b2…` / profile `townofwiley` (account `570…`). Keep them for historical recovery only. Live CMS work uses the Town CDK AppSync API above.

## Related

- [`admin-auth-runbook.md`](./admin-auth-runbook.md) — Cognito Staff group and Hosted UI
- [`CLERK-CMS-GUIDE.md`](./CLERK-CMS-GUIDE.md) — clerk task troubleshooting
- [`CMS-MODEL-ROUTE-MATRIX.md`](./CMS-MODEL-ROUTE-MATRIX.md) — SiteCopy routes
- [`CMS-CAPABILITY-EVALUATION.md`](./CMS-CAPABILITY-EVALUATION.md) — capability status (includes 2026-12-08 live re-verify)
