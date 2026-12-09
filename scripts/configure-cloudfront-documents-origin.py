#!/usr/bin/env python3
"""Attach CMS documents S3 bucket to CloudFront at /documents/* (same-origin PDFs).

Account: 818904800844 (profile tow). Distribution: E19PUUL2H76CZA.
Idempotent. Prefer this over the shell variant for reliable JSON updates.

  AWS_PROFILE=tow python3 scripts/configure-cloudfront-documents-origin.py
  AWS_PROFILE=tow python3 scripts/configure-cloudfront-documents-origin.py --dry-run
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile

DIST_ID = os.environ.get("TOWN_CF_DISTRIBUTION_ID", "E19PUUL2H76CZA")
DOCS_BUCKET = os.environ.get(
    "TOWN_DOCUMENTS_BUCKET", "townofwiley-documents-storage-818904800844"
)
REGION = os.environ.get("AWS_REGION", "us-east-2")
ORIGIN_ID = "tow-documents-storage-oac"
PATH = "/documents/*"
OAC_NAME = "tow-documents-oac-818904800844"
ACCOUNT = "818904800844"


def aws(*args: str) -> dict:
    out = subprocess.check_output(["aws", *args, "--output", "json"], text=True)
    return json.loads(out)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    ident = aws("sts", "get-caller-identity")
    if ident.get("Account") != ACCOUNT:
        print(f"error: account {ident.get('Account')} (expected {ACCOUNT})", file=sys.stderr)
        return 1

    dist = aws("cloudfront", "get-distribution-config", "--id", DIST_ID)
    etag = dist["ETag"]
    cfg = dist["DistributionConfig"]

    oacs = aws("cloudfront", "list-origin-access-controls")
    oac_id = None
    for item in (oacs.get("OriginAccessControlList") or {}).get("Items") or []:
        if item.get("Name") == OAC_NAME:
            oac_id = item["Id"]
            break
    if not oac_id:
        if args.dry_run:
            print(f"dry-run: would create OAC {OAC_NAME}")
            oac_id = "DRYRUN"
        else:
            created = aws(
                "cloudfront",
                "create-origin-access-control",
                "--origin-access-control-config",
                json.dumps(
                    {
                        "Name": OAC_NAME,
                        "Description": "Town CMS documents bucket read via CloudFront",
                        "SigningProtocol": "sigv4",
                        "SigningBehavior": "always",
                        "OriginAccessControlOriginType": "s3",
                    }
                ),
            )
            oac_id = created["OriginAccessControl"]["Id"]
            print("created OAC", oac_id)
    else:
        print("using OAC", oac_id)

    origins = [o for o in (cfg["Origins"].get("Items") or []) if o.get("Id") != ORIGIN_ID]
    origins.append(
        {
            "Id": ORIGIN_ID,
            "DomainName": f"{DOCS_BUCKET}.s3.{REGION}.amazonaws.com",
            "OriginPath": "",
            "CustomHeaders": {"Quantity": 0},
            "S3OriginConfig": {"OriginAccessIdentity": ""},
            "OriginAccessControlId": oac_id,
            "ConnectionAttempts": 3,
            "ConnectionTimeout": 10,
        }
    )
    cfg["Origins"] = {"Quantity": len(origins), "Items": origins}

    cache_policy = cfg["DefaultCacheBehavior"]["CachePolicyId"]
    rhp = cfg["DefaultCacheBehavior"].get("ResponseHeadersPolicyId")
    behaviors = [
        b
        for b in ((cfg.get("CacheBehaviors") or {}).get("Items") or [])
        if b.get("PathPattern") != PATH
    ]
    behavior = {
        "PathPattern": PATH,
        "TargetOriginId": ORIGIN_ID,
        "TrustedSigners": {"Enabled": False, "Quantity": 0},
        "TrustedKeyGroups": {"Enabled": False, "Quantity": 0},
        "ViewerProtocolPolicy": "redirect-to-https",
        "AllowedMethods": {
            "Quantity": 3,
            "Items": ["HEAD", "GET", "OPTIONS"],
            "CachedMethods": {"Quantity": 2, "Items": ["HEAD", "GET"]},
        },
        "SmoothStreaming": False,
        "Compress": True,
        "LambdaFunctionAssociations": {"Quantity": 0},
        "FunctionAssociations": {"Quantity": 0},
        "FieldLevelEncryptionId": "",
        "CachePolicyId": cache_policy,
        "GrpcConfig": {"Enabled": False},
    }
    if rhp:
        behavior["ResponseHeadersPolicyId"] = rhp
    behaviors.append(behavior)
    behaviors.sort(key=lambda b: b["PathPattern"])
    cfg["CacheBehaviors"] = {"Quantity": len(behaviors), "Items": behaviors}

    if args.dry_run:
        print(
            json.dumps(
                {
                    "Origins": [
                        {"Id": o["Id"], "DomainName": o["DomainName"]} for o in origins
                    ],
                    "Behaviors": [
                        {"PathPattern": b["PathPattern"], "TargetOriginId": b["TargetOriginId"]}
                        for b in behaviors
                    ],
                },
                indent=2,
            )
        )
        return 0

    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
        json.dump(cfg, fh)
        cfg_path = fh.name
    try:
        updated = aws(
            "cloudfront",
            "update-distribution",
            "--id",
            DIST_ID,
            "--if-match",
            etag,
            "--distribution-config",
            f"file://{cfg_path}",
        )
    finally:
        os.unlink(cfg_path)
    print("distribution", updated["Distribution"]["Id"], updated["Distribution"]["Status"])

    try:
        policy = json.loads(
            subprocess.check_output(
                [
                    "aws",
                    "s3api",
                    "get-bucket-policy",
                    "--bucket",
                    DOCS_BUCKET,
                    "--query",
                    "Policy",
                    "--output",
                    "text",
                ],
                text=True,
            )
        )
    except subprocess.CalledProcessError:
        policy = {"Version": "2012-10-17", "Statement": []}

    stmts = [s for s in policy.get("Statement", []) if s.get("Sid") != "AllowCloudFrontDocumentsRead"]
    stmts.append(
        {
            "Sid": "AllowCloudFrontDocumentsRead",
            "Effect": "Allow",
            "Principal": {"Service": "cloudfront.amazonaws.com"},
            "Action": "s3:GetObject",
            "Resource": [
                f"arn:aws:s3:::{DOCS_BUCKET}/documents/*",
                f"arn:aws:s3:::{DOCS_BUCKET}/public/documents/*",
            ],
            "Condition": {
                "StringEquals": {
                    "AWS:SourceArn": f"arn:aws:cloudfront::{ACCOUNT}:distribution/{DIST_ID}"
                }
            },
        }
    )
    policy["Statement"] = stmts
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as fh:
        json.dump(policy, fh)
        pol_path = fh.name
    try:
        subprocess.check_call(
            ["aws", "s3api", "put-bucket-policy", "--bucket", DOCS_BUCKET, "--policy", f"file://{pol_path}"]
        )
    finally:
        os.unlink(pol_path)
    print("bucket policy updated")

    inv = aws(
        "cloudfront",
        "create-invalidation",
        "--distribution-id",
        DIST_ID,
        "--paths",
        "/documents/*",
        "/meetings",
        "/meetings/*",
        "/news",
        "/news/*",
    )
    print("invalidation", inv["Invalidation"]["Id"])
    print("Verify: curl -sI https://townofwiley.gov/documents/newsletter/1786993747567-newsletter.pdf")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
