#!/usr/bin/env bash
# Apply S3 document bucket IAM inline policies for Cognito guest + Staff auth roles.
# SSOT: infrastructure/iam/documents-*-access-policy.json
# Roles: TowCms Cognito identity pool (account 818904800844 / profile tow).
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${REPO_ROOT}"

: "${AWS_PROFILE:=tow}"
: "${AWS_REGION:=us-east-2}"
export AWS_PROFILE AWS_REGION

UNAUTH_ROLE="${UNAUTH_ROLE:-tow-cms-unauth-role-818904800844}"
AUTH_ROLE="${AUTH_ROLE:-tow-cms-auth-role-818904800844}"

echo "Applying documentsGuestReadAccess -> ${UNAUTH_ROLE} (profile: ${AWS_PROFILE})"
aws iam put-role-policy \
  --role-name "${UNAUTH_ROLE}" \
  --policy-name documentsGuestReadAccess \
  --policy-document "file://${REPO_ROOT}/infrastructure/iam/documents-guest-read-access-policy.json"

echo "Applying documentsAuthAccess -> ${AUTH_ROLE}"
aws iam put-role-policy \
  --role-name "${AUTH_ROLE}" \
  --policy-name documentsAuthAccess \
  --policy-document "file://${REPO_ROOT}/infrastructure/iam/documents-auth-access-policy.json"

echo "Done. Guest + Staff document storage IAM policies updated."
