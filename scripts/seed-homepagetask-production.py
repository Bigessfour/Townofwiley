#!/usr/bin/env python3
"""
Seed HomepageTask rows for TowCms (account 818… / profile tow).

Mirrors APP_COPY.en/es topTasks so clerks can edit live How do I… cards.
Idempotent upserts by stable id (homepage-task-0 … homepage-task-5).

Usage:
  AWS_PROFILE=tow AWS_DEFAULT_REGION=us-east-2 python3 scripts/seed-homepagetask-production.py
  AWS_PROFILE=tow python3 scripts/seed-homepagetask-production.py --dry-run
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone

REGION = os.environ.get("AWS_DEFAULT_REGION", "us-east-2")
PROFILE = os.environ.get("AWS_PROFILE", "tow")
TABLE = os.environ.get(
    "HOMEPAGETASK_TABLE",
    "HomepageTask-okoh3v23ord33kuggsg3p5n4sm-NONE",
)
ENDPOINT = os.environ.get(
    "APPSYNC_CMS_ENDPOINT",
    "https://g6p4g3eyqjhmpctbbvtduj3h7m.appsync-api.us-east-2.amazonaws.com/graphql",
).strip()
DRY_RUN = "--dry-run" in sys.argv
ENV = {**os.environ, "AWS_PROFILE": PROFILE, "AWS_DEFAULT_REGION": REGION}

# Keep in sync with src/app/app-copy/app-copy.ts topTasks (en + es).
TASKS = [
    {
        "id": "homepage-task-0",
        "titleEn": "Ask about a town ordinance",
        "titleEs": "Preguntar sobre una ordenanza",
        "descriptionEn": (
            "Ask the municipal code assistant about adopted Wiley ordinances. It cites the section."
        ),
        "descriptionEs": (
            "Pregunte al asistente del codigo municipal sobre ordenanzas adoptadas. Cita la seccion."
        ),
        "noteEn": "Answers stay on the municipal code.",
        "noteEs": "Las respuestas se quedan en el codigo municipal.",
        "href": "/ordinances",
        "displayOrder": 0,
    },
    {
        "id": "homepage-task-1",
        "titleEn": "Pay utility bill",
        "titleEs": "Pagar recibo de servicios",
        "descriptionEn": "Pay your water and utility bills online or find payment options.",
        "descriptionEs": (
            "Pague sus recibos de agua y servicios en línea o encuentre opciones de pago."
        ),
        "noteEn": "Contact Town Hall for payment assistance.",
        "noteEs": "Contacte al Ayuntamiento para asistencia con pagos.",
        "href": "/pay-bill",
        "displayOrder": 1,
    },
    {
        "id": "homepage-task-2",
        "titleEn": "Report a street or utility issue",
        "titleEs": "Reportar un problema de calle o servicio",
        "descriptionEn": "Report potholes, outages, drainage issues, or streetlight problems.",
        "descriptionEs": "Reportar baches, cortes, problemas de drenaje o alumbrado público.",
        "noteEn": "Submit your report directly to town services.",
        "noteEs": "Envíe su reporte directamente a los servicios del pueblo.",
        "href": "/services#issue-report",
        "displayOrder": 2,
    },
    {
        "id": "homepage-task-3",
        "titleEn": "Find a meeting or agenda",
        "titleEs": "Encontrar una reunión o agenda",
        "descriptionEn": "View upcoming meetings, agendas, and past minutes.",
        "descriptionEs": "Ver reuniones próximas, agendas y minutas pasadas.",
        "noteEn": "All meeting information is available here.",
        "noteEs": "Toda la información de reuniones está disponible aquí.",
        "href": "/meetings",
        "displayOrder": 3,
    },
    {
        "id": "homepage-task-4",
        "titleEn": "Browse the Community Calendar",
        "titleEs": "Ver el calendario comunitario",
        "descriptionEn": (
            "See yard sales, school events, fundraisers, and other community gatherings."
        ),
        "descriptionEs": (
            "Vea ventas de garaje, eventos escolares, recaudaciones y otras reuniones comunitarias."
        ),
        "noteEn": "Residents can also submit events for Clerk review.",
        "noteEs": "Los residentes también pueden enviar eventos para revisión de la secretaria.",
        "href": "/meetings#community",
        "displayOrder": 4,
    },
    {
        "id": "homepage-task-5",
        "titleEn": "Contact the Town Clerk",
        "titleEs": "Contactar a la secretaria del pueblo",
        "descriptionEn": "Email clerk@townofwiley.gov for records or clerk assistance.",
        "descriptionEs": (
            "Escriba a clerk@townofwiley.gov para registros o ayuda de la secretaria."
        ),
        "noteEn": "Call Town Hall at (719) 829-4974 if you need help right away.",
        "noteEs": "Llame al Ayuntamiento al (719) 829-4974 si necesita ayuda de inmediato.",
        "href": "/contact",
        "displayOrder": 5,
    },
]


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def aws(*args: str) -> None:
    cmd = ["aws", *args, "--region", REGION]
    if DRY_RUN:
        print("DRY", " ".join(cmd[:6]), "…")
        return
    subprocess.run(cmd, env=ENV, check=True)


def resolve_api_key() -> str:
    env_key = (
        os.environ.get("APPSYNC_CMS_API_KEY", "").strip()
        or os.environ.get("APPSYNC_API_KEY", "").strip()
    )
    if env_key:
        return env_key
    proc = subprocess.run(
        [
            "aws",
            "cloudformation",
            "describe-stacks",
            "--stack-name",
            "TowCms",
            "--query",
            "Stacks[0].Outputs[?OutputKey=='GraphQLApiKey'].OutputValue",
            "--output",
            "text",
            "--region",
            REGION,
        ],
        env=ENV,
        text=True,
        capture_output=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr or "Could not read TowCms GraphQLApiKey")
    return proc.stdout.strip()


def seed_rows(ts: str) -> None:
    for row in TASKS:
        item = {
            "id": {"S": row["id"]},
            "titleEn": {"S": row["titleEn"]},
            "titleEs": {"S": row["titleEs"]},
            "descriptionEn": {"S": row["descriptionEn"]},
            "descriptionEs": {"S": row["descriptionEs"]},
            "noteEn": {"S": row["noteEn"]},
            "noteEs": {"S": row["noteEs"]},
            "href": {"S": row["href"]},
            "displayOrder": {"N": str(row["displayOrder"])},
            "active": {"BOOL": True},
            "__typename": {"S": "HomepageTask"},
            "createdAt": {"S": ts},
            "updatedAt": {"S": ts},
        }
        print(f"Upsert HomepageTask id={row['id']} href={row['href']}")
        aws(
            "dynamodb",
            "put-item",
            "--table-name",
            TABLE,
            "--item",
            json.dumps(item),
        )


def verify_graphql(api_key: str) -> None:
    query = (
        "query { listHomepageTasks(limit: 20) { items { id titleEn href active displayOrder } } }"
    )
    req = urllib.request.Request(
        ENDPOINT,
        data=json.dumps({"query": query}).encode(),
        headers={"Content-Type": "application/json", "x-api-key": api_key},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        body = json.loads(resp.read().decode())
    if body.get("errors"):
        raise RuntimeError(f"listHomepageTasks failed: {body['errors']}")
    items = body["data"]["listHomepageTasks"]["items"]
    active = [item for item in items if item.get("active")]
    print(f"listHomepageTasks active count={len(active)}")
    for item in sorted(active, key=lambda row: row.get("displayOrder") or 0):
        print(f"  {item.get('displayOrder')}: {item.get('id')} → {item.get('href')}")
    if len(active) < len(TASKS):
        raise RuntimeError(f"Expected at least {len(TASKS)} active HomepageTask rows")


def main() -> int:
    ts = now_iso()
    print(f"Seeding {TABLE} via profile={PROFILE} region={REGION}")
    seed_rows(ts)
    if DRY_RUN:
        print("Dry run complete (no GraphQL verify).")
        return 0
    api_key = resolve_api_key()
    verify_graphql(api_key)
    print("HomepageTask seed complete.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
