#!/usr/bin/env bash
# Refresh AWS CLI credentials for the official Town of Wiley account 818904800844.
# Preferred profile: tow (see infrastructure/town-aws-account.json).
#
# Usage:
#   bash scripts/aws-login-town.sh          # profile tow
#   bash scripts/aws-login-town.sh tow
#
# Legacy personal account 570912405222 (profile steve / steve-personal) is not
# the Town site account — do not use it for CMS, hosting, or Lambda deploys.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
readonly EXPECTED_ACCOUNT="$(
  python3 -c "import json; print(json.load(open('${REPO_ROOT}/infrastructure/town-aws-account.json'))['accountId'])" 2>/dev/null \
    || echo "818904800844"
)"
WHO="${1:-tow}"

case "$WHO" in
  tow | town | townofwiley)
    PROFILE="tow"
    ;;
  *)
    echo "Usage: $0 [tow]" >&2
    echo "Official Town account is ${EXPECTED_ACCOUNT} via profile tow." >&2
    exit 1
    ;;
esac

echo "Opening browser login for profile=${PROFILE} (expected account ${EXPECTED_ACCOUNT})…"
if aws sso login --profile "${PROFILE}" 2>/dev/null; then
  :
elif command -v aws >/dev/null && aws login --help >/dev/null 2>&1; then
  aws login --profile "${PROFILE}"
else
  echo "Configure SSO for profile ${PROFILE}, then re-run." >&2
  exit 1
fi

ACCT="$(aws sts get-caller-identity --profile "${PROFILE}" --query Account --output text)"
ARN="$(aws sts get-caller-identity --profile "${PROFILE}" --query Arn --output text)"
if [[ "${ACCT}" != "${EXPECTED_ACCOUNT}" ]]; then
  echo "error: logged into ${ACCT}, expected ${EXPECTED_ACCOUNT}" >&2
  exit 1
fi
echo "OK: ${ARN}"
echo "Use: export AWS_PROFILE=${PROFILE} AWS_DEFAULT_REGION=us-east-2"
