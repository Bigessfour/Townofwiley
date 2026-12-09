#!/usr/bin/env python3
"""Deploy CMS change audit stream + staff recent-changes API."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any
from zipfile import ZIP_DEFLATED, ZipFile

REPO_ROOT = Path(__file__).resolve().parent.parent
_SCRIPTS_DIR = Path(__file__).resolve().parent
if str(_SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS_DIR))
from _deploy_lambda_url import (  # noqa: E402
    ensure_handler_only_function_url_cors,
    ensure_none_auth_function_url_public_access,
)

BACKEND_DIR = REPO_ROOT / "infrastructure" / "cms-change-notifier"
INVENTORY_PATH = REPO_ROOT / "infrastructure" / "cms-inventory.json"
BINDINGS_PATH = REPO_ROOT / "infrastructure" / "gen1-production-bindings.json"
TOWN_ACCOUNT_PATH = REPO_ROOT / "infrastructure" / "town-aws-account.json"
MANIFEST_PATH = REPO_ROOT / "infrastructure" / "aws-infrastructure.manifest.json"
DLQ_NAME = "TownOfWileyCmsChangeNotifierDLQ"
# AWS guidance: bound retries + bisect so a poison record cannot stall a shard forever.
ESM_MAXIMUM_RETRY_ATTEMPTS = 5
ESM_MAXIMUM_RECORD_AGE_SECONDS = 3600
ESM_BATCH_SIZE = 10


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Deploy CMS audit change notifier.")
    parser.add_argument("--function-name", default="TownOfWileyCmsChangeNotifier")
    parser.add_argument("--role-name", default="TownOfWileyCmsChangeNotifierRole")
    parser.add_argument("--audit-table", default="TownOfWileyCmsAuditLog")
    parser.add_argument("--region", default="us-east-2")
    parser.add_argument("--runtime", default="python3.13")
    parser.add_argument(
        "--appsync-endpoint",
        default="",
        help="Public CMS GraphQL endpoint (defaults to gen1-production-bindings.json).",
    )
    parser.add_argument(
        "--appsync-api-key",
        default="",
        help="Public CMS API key (defaults to APPSYNC_CMS_API_KEY / APPSYNC_API_KEY env).",
    )
    parser.add_argument(
        "--snapshot-bucket",
        default="",
        help="Static site bucket for cms-snapshot.json (defaults to bindings hosting bucket).",
    )
    parser.add_argument(
        "--skip-manifest-update",
        action="store_true",
        help="Do not rewrite functionUrlEndpoint in aws-infrastructure.manifest.json.",
    )
    return parser.parse_args()


def expected_town_account_id() -> str:
    if TOWN_ACCOUNT_PATH.exists():
        payload = json.loads(TOWN_ACCOUNT_PATH.read_text(encoding="utf-8"))
        account = str(payload.get("accountId", "")).strip()
        if account:
            return account
    return "818904800844"


def assert_tow_account(region: str) -> str:
    account = resolve_account_id(region)
    expected = expected_town_account_id()
    if account != expected:
        raise RuntimeError(
            f"Refusing deploy: caller account {account} != Town SSOT {expected}. "
            "Use AWS_PROFILE=tow (account 818904800844)."
        )
    return account


def run_aws(command: list[str], *, region: str, expect_json: bool = True) -> Any:
    process = subprocess.run(
        ["aws", *command, "--region", region],
        cwd=REPO_ROOT,
        check=False,
        capture_output=True,
        text=True,
    )
    if process.returncode != 0:
        raise RuntimeError(
            process.stderr.strip() or process.stdout.strip() or "AWS CLI failed."
        )
    output = process.stdout.strip()
    if not expect_json:
        return output
    return json.loads(output) if output else {}


def package_backend() -> Path:
    temp_dir = Path(tempfile.mkdtemp(prefix="townofwiley-cms-change-notifier-"))
    deps_dir = temp_dir / "deps"
    subprocess.run(
        [
            sys.executable,
            "-m",
            "pip",
            "install",
            "-r",
            str(BACKEND_DIR / "requirements.txt"),
            "-t",
            str(deps_dir),
            "--quiet",
        ],
        check=True,
    )
    archive_path = temp_dir / "cms-change-notifier.zip"
    with ZipFile(archive_path, "w", ZIP_DEFLATED) as archive:
        for path in BACKEND_DIR.rglob("*.py"):
            if path.parts[-2] == "tests":
                continue
            archive.write(path, path.relative_to(BACKEND_DIR))
        for path in deps_dir.rglob("*"):
            if path.is_file():
                archive.write(path, path.relative_to(deps_dir))
    return archive_path


def ensure_audit_table(table_name: str, region: str) -> str:
    try:
        table = run_aws(
            ["dynamodb", "describe-table", "--table-name", table_name], region=region
        )
        return table["Table"]["TableArn"]
    except RuntimeError:
        run_aws(
            [
                "dynamodb",
                "create-table",
                "--table-name",
                table_name,
                "--attribute-definitions",
                json.dumps(
                    [
                        {"AttributeName": "pk", "AttributeType": "S"},
                        {"AttributeName": "sk", "AttributeType": "S"},
                    ],
                ),
                "--key-schema",
                json.dumps(
                    [
                        {"AttributeName": "pk", "KeyType": "HASH"},
                        {"AttributeName": "sk", "KeyType": "RANGE"},
                    ],
                ),
                "--billing-mode",
                "PAY_PER_REQUEST",
            ],
            region=region,
        )
        run_aws(
            ["dynamodb", "wait", "table-exists", "--table-name", table_name],
            region=region,
            expect_json=False,
        )
        table = run_aws(
            ["dynamodb", "describe-table", "--table-name", table_name], region=region
        )
        return table["Table"]["TableArn"]


def cms_source_tables() -> list[str]:
    inventory = json.loads(INVENTORY_PATH.read_text(encoding="utf-8"))
    return [
        model["tableName"]
        for model in inventory.get("models", [])
        if model.get("clerkEditorModel")
    ]


def ensure_stream_enabled(table_name: str, region: str) -> str:
    table = run_aws(
        ["dynamodb", "describe-table", "--table-name", table_name], region=region
    )
    stream = table["Table"].get("LatestStreamArn")
    if stream:
        return stream
    run_aws(
        [
            "dynamodb",
            "update-table",
            "--table-name",
            table_name,
            "--stream-specification",
            "StreamEnabled=true,StreamViewType=NEW_AND_OLD_IMAGES",
        ],
        region=region,
    )
    time.sleep(5)
    table = run_aws(
        ["dynamodb", "describe-table", "--table-name", table_name], region=region
    )
    stream = table["Table"].get("LatestStreamArn")
    if not stream:
        raise RuntimeError(f"Failed to enable stream on {table_name}")
    return stream


def resolve_account_id(region: str) -> str:
    identity = run_aws(["sts", "get-caller-identity"], region=region)
    account = str(identity.get("Account", "")).strip()
    if not account:
        raise RuntimeError("Unable to resolve AWS account id for IAM stream ARNs.")
    return account


def resolve_cms_table_suffix(source_tables: list[str], api_id: str) -> str:
    """Derive DynamoDB table suffix from inventory (Gen1 uses -{apiId}-NONE, not -main)."""
    marker = f"-{api_id}-"
    for name in source_tables:
        idx = name.find(marker)
        if idx >= 0:
            return name[idx:]
    return f"-{api_id}-NONE"


def ensure_dlq(queue_name: str, region: str, account: str) -> str:
    del account  # reserved for future cross-account asserts; ARN comes from SQS
    try:
        result = run_aws(
            ["sqs", "get-queue-url", "--queue-name", queue_name],
            region=region,
        )
        queue_url = result["QueueUrl"]
    except RuntimeError:
        result = run_aws(
            [
                "sqs",
                "create-queue",
                "--queue-name",
                queue_name,
                "--attributes",
                json.dumps({"MessageRetentionPeriod": "1209600"}),
            ],
            region=region,
        )
        queue_url = result["QueueUrl"]
    attrs = run_aws(
        [
            "sqs",
            "get-queue-attributes",
            "--queue-url",
            queue_url,
            "--attribute-names",
            "QueueArn",
        ],
        region=region,
    )
    queue_arn = (attrs.get("Attributes") or {}).get("QueueArn", "").strip()
    if not queue_arn:
        raise RuntimeError(f"Unable to resolve QueueArn for {queue_name}")
    return queue_arn


def ensure_role(
    role_name: str,
    *,
    audit_table_arn: str,
    source_tables: list[str],
    snapshot_bucket: str,
    region: str,
    dlq_arn: str,
) -> str:
    account = resolve_account_id(region)
    trust = {
        "Version": "2012-10-17",
        "Statement": [
            {
                "Effect": "Allow",
                "Principal": {"Service": "lambda.amazonaws.com"},
                "Action": "sts:AssumeRole",
            }
        ],
    }
    stream_resources = [
        f"arn:aws:dynamodb:{region}:{account}:table/{name}/stream/*"
        for name in source_tables
    ]
    inline = {
        "Version": "2012-10-17",
        "Statement": [
            {
                "Effect": "Allow",
                "Action": [
                    "dynamodb:GetRecords",
                    "dynamodb:GetShardIterator",
                    "dynamodb:DescribeStream",
                    "dynamodb:ListStreams",
                ],
                "Resource": stream_resources,
            },
            {
                "Effect": "Allow",
                "Action": ["dynamodb:PutItem", "dynamodb:Query"],
                "Resource": [audit_table_arn, f"{audit_table_arn}/index/*"],
            },
            {
                "Effect": "Allow",
                "Action": ["s3:PutObject"],
                "Resource": [
                    f"arn:aws:s3:::{snapshot_bucket}/cms-snapshot.json",
                    f"arn:aws:s3:::{snapshot_bucket}/cms-revision.json",
                ],
            },
            {
                "Effect": "Allow",
                "Action": ["sqs:SendMessage"],
                "Resource": [dlq_arn],
            },
        ],
    }
    try:
        role = run_aws(
            ["iam", "get-role", "--role-name", role_name], region="us-east-1"
        )
        role_arn = role["Role"]["Arn"]
    except RuntimeError:
        with tempfile.NamedTemporaryFile("w", suffix="-trust.json", delete=False) as fh:
            json.dump(trust, fh)
            trust_path = fh.name
        role = run_aws(
            [
                "iam",
                "create-role",
                "--role-name",
                role_name,
                "--assume-role-policy-document",
                f"file://{trust_path}",
            ],
            region="us-east-1",
        )
        role_arn = role["Role"]["Arn"]
        run_aws(
            [
                "iam",
                "attach-role-policy",
                "--role-name",
                role_name,
                "--policy-arn",
                "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole",
            ],
            region="us-east-1",
            expect_json=False,
        )
        time.sleep(10)
    with tempfile.NamedTemporaryFile("w", suffix="-policy.json", delete=False) as fh:
        json.dump(inline, fh)
        policy_path = fh.name
    run_aws(
        [
            "iam",
            "put-role-policy",
            "--role-name",
            role_name,
            "--policy-name",
            "TownOfWileyCmsChangeNotifierPolicy",
            "--policy-document",
            f"file://{policy_path}",
        ],
        region="us-east-1",
        expect_json=False,
    )
    return role_arn


def ensure_lambda(
    function_name: str,
    role_arn: str,
    runtime: str,
    archive_path: Path,
    environment: dict[str, str],
    region: str,
) -> str:
    env_json = json.dumps({"Variables": environment})
    try:
        details = run_aws(
            ["lambda", "get-function", "--function-name", function_name], region=region
        )
        run_aws(
            [
                "lambda",
                "update-function-code",
                "--function-name",
                function_name,
                "--zip-file",
                f"fileb://{archive_path}",
            ],
            region=region,
        )
        run_aws(
            ["lambda", "wait", "function-updated-v2", "--function-name", function_name],
            region=region,
            expect_json=False,
        )
        run_aws(
            [
                "lambda",
                "update-function-configuration",
                "--function-name",
                function_name,
                "--handler",
                "index.handler",
                "--runtime",
                runtime,
                "--timeout",
                "60",
                "--memory-size",
                "256",
                "--role",
                role_arn,
                "--environment",
                env_json,
            ],
            region=region,
        )
        run_aws(
            ["lambda", "wait", "function-updated-v2", "--function-name", function_name],
            region=region,
            expect_json=False,
        )
        return details["Configuration"]["FunctionArn"]
    except RuntimeError:
        details = run_aws(
            [
                "lambda",
                "create-function",
                "--function-name",
                function_name,
                "--runtime",
                runtime,
                "--role",
                role_arn,
                "--handler",
                "index.handler",
                "--timeout",
                "60",
                "--memory-size",
                "256",
                "--zip-file",
                f"fileb://{archive_path}",
                "--environment",
                env_json,
            ],
            region=region,
        )
        return details["FunctionArn"]


def _esm_hardening_args(dlq_arn: str) -> list[str]:
    # Bisect + bounded retries + on-failure SQS per AWS DynamoDB Streams guidance.
    # Partial-batch response (ReportBatchItemFailures) omitted until the handler emits
    # {batchItemFailures:[...]}; misconfiguring that marks every batch as failed.
    return [
        "--batch-size",
        str(ESM_BATCH_SIZE),
        "--bisect-batch-on-function-error",
        "--maximum-retry-attempts",
        str(ESM_MAXIMUM_RETRY_ATTEMPTS),
        "--maximum-record-age-in-seconds",
        str(ESM_MAXIMUM_RECORD_AGE_SECONDS),
        "--destination-config",
        json.dumps({"OnFailure": {"Destination": dlq_arn}}),
    ]


def _retry_stream_iam(action: list[str], *, region: str, attempts: int = 6) -> Any:
    """Retry ESM create/update while IAM stream permissions settle."""
    last_error: RuntimeError | None = None
    for attempt in range(attempts):
        try:
            return run_aws(action, region=region)
        except RuntimeError as error:
            last_error = error
            message = str(error).lower()
            retryable = (
                "cannot access stream" in message
                or "invalidparametervalueexception" in message
                or "resourceinuseexception" in message
            )
            if not retryable or attempt == attempts - 1:
                raise
            time.sleep(2 * (attempt + 1))
    assert last_error is not None
    raise last_error


def ensure_stream_mapping(
    function_name: str,
    stream_arn: str,
    table_name: str,
    region: str,
    *,
    dlq_arn: str,
) -> None:
    del table_name  # reserved for future per-table filters
    mappings = run_aws(
        [
            "lambda",
            "list-event-source-mappings",
            "--function-name",
            function_name,
            "--event-source-arn",
            stream_arn,
        ],
        region=region,
    ).get("EventSourceMappings", [])
    if mappings:
        for mapping in mappings:
            _retry_stream_iam(
                [
                    "lambda",
                    "update-event-source-mapping",
                    "--uuid",
                    mapping["UUID"],
                    "--enabled",
                    *_esm_hardening_args(dlq_arn),
                ],
                region=region,
            )
        return
    try:
        _retry_stream_iam(
            [
                "lambda",
                "create-event-source-mapping",
                "--function-name",
                function_name,
                "--event-source-arn",
                stream_arn,
                "--starting-position",
                "LATEST",
                *_esm_hardening_args(dlq_arn),
            ],
            region=region,
        )
    except RuntimeError as error:
        if "already exists" not in str(error).lower():
            raise


def update_manifest_function_url(function_name: str, function_url: str) -> None:
    if not MANIFEST_PATH.exists():
        return
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    updated = False
    for entry in manifest.get("lambdaFunctions", []):
        if entry.get("functionName") == function_name:
            entry["functionUrlEndpoint"] = function_url.rstrip("/") + "/"
            entry["accountId"] = expected_town_account_id()
            updated = True
            break
    if updated:
        MANIFEST_PATH.write_text(
            json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
        )


def ensure_function_url(function_name: str, region: str) -> str:
    try:
        result = run_aws(
            ["lambda", "get-function-url-config", "--function-name", function_name],
            region=region,
        )
        url = result["FunctionUrl"]
    except RuntimeError:
        result = run_aws(
            [
                "lambda",
                "create-function-url-config",
                "--function-name",
                function_name,
                "--auth-type",
                "NONE",
            ],
            region=region,
        )
        url = result["FunctionUrl"]
    ensure_none_auth_function_url_public_access(function_name, region, run_aws)
    ensure_handler_only_function_url_cors(function_name, region, run_aws)
    return url.rstrip("/")


def main() -> int:
    args = parse_args()
    account = assert_tow_account(args.region)
    bindings = json.loads(BINDINGS_PATH.read_text(encoding="utf-8"))
    source_tables = cms_source_tables()
    api_id = str(bindings.get("appSync", {}).get("apiId", "")).strip()
    if not api_id:
        raise RuntimeError("gen1-production-bindings.json missing appSync.apiId")
    table_suffix = resolve_cms_table_suffix(source_tables, api_id)
    audit_arn = ensure_audit_table(args.audit_table, args.region)
    dlq_arn = ensure_dlq(DLQ_NAME, args.region, account)
    stream_arns = [ensure_stream_enabled(name, args.region) for name in source_tables]
    archive = package_backend()
    snapshot_bucket = (
        args.snapshot_bucket.strip()
        or bindings.get("hosting", {}).get("s3Bucket", "")
        or f"townofwiley-static-site-{account}"
    )
    appsync_endpoint = (
        args.appsync_endpoint.strip()
        or bindings.get("appSync", {}).get("graphqlEndpoint", "").strip()
        or os.environ.get("APPSYNC_CMS_ENDPOINT", "").strip()
    )
    appsync_api_key = (
        args.appsync_api_key.strip()
        or os.environ.get("APPSYNC_CMS_API_KEY", "").strip()
        or os.environ.get("APPSYNC_API_KEY", "").strip()
    )
    if not appsync_endpoint or not appsync_api_key:
        raise RuntimeError(
            "APPSYNC_CMS_ENDPOINT and APPSYNC_CMS_API_KEY are required so the "
            "change notifier can republish /cms-snapshot.json. Pass --appsync-endpoint "
            "/ --appsync-api-key or export env vars from runtime-config / secrets."
        )
    role_arn = ensure_role(
        args.role_name,
        audit_table_arn=audit_arn,
        source_tables=source_tables,
        snapshot_bucket=snapshot_bucket,
        region=args.region,
        dlq_arn=dlq_arn,
    )
    environment = {
        "AUDIT_LOG_TABLE": args.audit_table,
        "COGNITO_USER_POOL_ID": bindings["cognito"]["userPoolId"],
        "COGNITO_CLIENT_ID": bindings["cognito"]["userPoolClientId"],
        "STAFF_GROUP": bindings["cognito"].get("staffGroup", "Staff"),
        "CMS_TABLE_SUFFIX": table_suffix,
        "CMS_AUDIT_IGNORED_MODELS": "",
        "CMS_SNAPSHOT_BUCKET": snapshot_bucket,
        "CMS_SNAPSHOT_PUBLISH_ENABLED": "true",
        "APPSYNC_CMS_ENDPOINT": appsync_endpoint,
        "APPSYNC_CMS_API_KEY": appsync_api_key,
    }
    function_arn = ensure_lambda(
        args.function_name,
        role_arn,
        args.runtime,
        archive,
        environment,
        args.region,
    )
    # IAM role updates need a short settle before ESM Create/Update accepts stream access.
    time.sleep(8)
    for table_name, stream_arn in zip(source_tables, stream_arns, strict=True):
        ensure_stream_mapping(
            args.function_name,
            stream_arn,
            table_name,
            args.region,
            dlq_arn=dlq_arn,
        )
    function_url = ensure_function_url(args.function_name, args.region)
    if not args.skip_manifest_update:
        update_manifest_function_url(args.function_name, function_url)
    print(
        json.dumps(
            {
                "accountId": account,
                "functionArn": function_arn,
                "functionUrl": function_url,
                "recentEndpoint": f"{function_url}/recent",
                "auditTable": args.audit_table,
                "cmsTableSuffix": table_suffix,
                "dlqArn": dlq_arn,
                "streamTables": len(source_tables),
                "esm": {
                    "bisectBatchOnFunctionError": True,
                    "maximumRetryAttempts": ESM_MAXIMUM_RETRY_ATTEMPTS,
                    "maximumRecordAgeInSeconds": ESM_MAXIMUM_RECORD_AGE_SECONDS,
                },
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
