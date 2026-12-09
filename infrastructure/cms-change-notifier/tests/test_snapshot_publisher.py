import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from snapshot_publisher import (
    announcement_is_publicly_visible,
    build_revision_manifest,
    build_snapshot,
    publish_public_cms_snapshot,
)


class SnapshotPublisherTests(unittest.TestCase):
    def test_build_revision_manifest_uses_saved_at(self) -> None:
        manifest = build_revision_manifest({"savedAt": "2026-06-20T12:00:00.000Z"})
        self.assertEqual(manifest["revision"], "2026-06-20T12:00:00.000Z")

    def test_publish_public_cms_snapshot_writes_snapshot_and_revision(self) -> None:
        storage = MagicMock()
        core = {
            "listSiteSettings": {"items": [{"townName": "Town of Wiley"}]},
            "listAlertBanners": {"items": []},
            "listAnnouncements": {"items": []},
            "listEvents": {"items": []},
            "listOfficialContacts": {"items": []},
        }
        extended = {
            "listBusinesses": {"items": []},
            "listPublicDocuments": {"items": []},
            "listExternalNewsLinks": {"items": []},
            "listLeadershipRosterEntries": {
                "items": [{"id": "1", "lineEn": "Mayor: Pat"}]
            },
        }

        with patch(
            "snapshot_publisher.fetch_public_cms_snapshot",
            return_value=build_snapshot(core, extended, build_sha="abc"),
        ):
            result = publish_public_cms_snapshot(
                storage=storage,
                endpoint="https://example.appsync-api.us-east-2.amazonaws.com/graphql",
                api_key="test-key",
            )

        self.assertTrue(result["revision"])
        self.assertEqual(storage.put_json.call_count, 2)
        snapshot_call = storage.put_json.call_args_list[0].kwargs
        revision_call = storage.put_json.call_args_list[1].kwargs
        self.assertEqual(snapshot_call["key"], "cms-snapshot.json")
        self.assertEqual(revision_call["key"], "cms-revision.json")
        self.assertEqual(
            revision_call["payload"]["revision"], snapshot_call["payload"]["savedAt"]
        )

    def test_build_snapshot_drops_draft_and_disabled_banner(self) -> None:
        core = {
            "listSiteSettings": {"items": [{"townName": "Town of Wiley"}]},
            "listAlertBanners": {
                "items": [
                    {"id": "a1", "enabled": False, "title": "Off"},
                    {"id": "a2", "enabled": True, "title": "On"},
                ]
            },
            "listAnnouncements": {
                "items": [
                    {
                        "id": "n1",
                        "active": True,
                        "publishStatus": "draft",
                        "title": "Draft",
                    },
                    {
                        "id": "n2",
                        "active": True,
                        "publishStatus": "published",
                        "title": "Live",
                    },
                ]
            },
            "listEvents": {"items": []},
            "listOfficialContacts": {"items": []},
        }
        extended = {
            "listBusinesses": {"items": []},
            "listPublicDocuments": {"items": []},
            "listExternalNewsLinks": {"items": []},
            "listLeadershipRosterEntries": {"items": []},
            "listSiteCopies": {"items": []},
        }
        snapshot = build_snapshot(core, extended, build_sha="abc")
        self.assertEqual([item["id"] for item in snapshot["noticeRecords"]], ["n2"])
        self.assertEqual(
            [item["id"] for item in snapshot["alertBannerRecords"]], ["a2"]
        )
        self.assertFalse(
            announcement_is_publicly_visible({"active": True, "publishStatus": "draft"})
        )

    def test_announcement_schedule_visibility(self) -> None:
        from datetime import UTC, datetime, timedelta

        now = datetime(2026, 6, 15, 12, 0, tzinfo=UTC)
        future = (now + timedelta(days=1)).isoformat().replace("+00:00", "Z")
        past = (now - timedelta(days=1)).isoformat().replace("+00:00", "Z")
        self.assertFalse(
            announcement_is_publicly_visible(
                {"active": True, "publishStatus": "published", "publishAt": future},
                now=now,
            )
        )
        self.assertTrue(
            announcement_is_publicly_visible(
                {"active": True, "publishStatus": "published", "publishAt": past},
                now=now,
            )
        )
        self.assertTrue(
            announcement_is_publicly_visible(
                {
                    "active": True,
                    "publishStatus": "published",
                    "publishAt": "not-a-date",
                },
                now=now,
            )
        )


if __name__ == "__main__":
    unittest.main()
