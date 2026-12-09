---
description: 'Use when managing AWS hosting elements for this repo, including S3 + CloudFront static hosting, CloudFormation, IAM, S3, AppSync, Lambda Function URLs, and deployment troubleshooting. (Amplify Hosting was decommissioned June 2026.)'
name: 'AWS Hosting Standards'
applyTo:
  - 'amplify/**'
  - 'amplify.yml'
  - 'src/app/amplify-config.ts'
  - 'docs/amplify-*.md'
  - 'docs/*SOT*.md'
  - 'scripts/*cloudfront*'
---

# AWS Hosting Standards (Updated June 2026)

**Current frontend hosting:** S3 `townofwiley-static-site-818904800844` + CloudFront `E19PUUL2H76CZA` in account `818904800844` (profile `tow`). Full IDs: `infrastructure/aws-infrastructure.manifest.json`.

- **Production CD:** green push to `main` auto-deploys via GitHub Actions (`deploy-production` job in `ci.yml`) using OIDC role `GitHubActions-TownOfWiley-StaticSiteDeploy`. Runbook: [`docs/github-actions-production-deploy.md`](../../docs/github-actions-production-deploy.md). Canonical script: [`scripts/deploy-static-site.sh`](../../scripts/deploy-static-site.sh) (`npm run deploy:site` for local break-glass).

- Use the repository runbooks in `docs/` first (especially `AWS_INFRASTRUCTURE_SOT.md`, `aws-cost-optimization-runbook.md`, and historical `AMPLIFY_HOSTING_SOT.md` for build/CSP context).
- For frontend deploys: **automatic** on merge to `main` (Site CI artifact → [`scripts/deploy-static-site.sh`](../../scripts/deploy-static-site.sh) → CloudFront invalidation); **manual** via `npm run deploy:site` or GitHub **Deploy production (manual)**. Tiered Cache-Control passes match manifest `hosting.deployCommand`.
- Amplify Hosting and Gen 2 are decommissioned. The live Gen 1 CMS is AppSync `okoh3v23ord33kuggsg3p5n4sm`, staff Cognito pool `us-east-2_bHk9UcenK`, and documents bucket `townofwiley-documents-storage-818904800844`. See `docs/gen2-decommissioned.md`.
- Prefer the AWS Toolkit and AWS AI Toolkit extensions for cloud navigation when they are available in VS Code.
- Keep CloudFormation, IAM, S3, and CloudFront changes narrow and reversible.
- Treat backend (AppSync, Lambda Function URLs for chatbot/contact, DynamoDB) changes as high-impact.
- Do not change secrets or environment values unless the repo scripts or runbooks call for it.
- Verify hosting / infra changes against `npm run verify:aws-infra`, live `curl -I https://townofwiley.gov` (or the CloudFront domain), and the manifests before widening scope.
- Cost and free-tier posture: see `docs/aws-cost-optimization-runbook.md` (1-day CW retention, no WAF rate ACLs on public endpoints, minimal resources).
