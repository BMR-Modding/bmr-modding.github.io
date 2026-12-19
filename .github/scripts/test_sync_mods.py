"""Offline checks. These synthetic releases never leave memory."""

import unittest
from unittest.mock import patch

import sync_mods as sync


def fixture(mid, title, **extra):
    return {"modId": mid, "name": title, "summary": "", "status": "published",
            "gameId": sync.GAME, "uploader": {"memberId": 95556538},
            "createdAt": "2026-01-01T00:00:00Z", "adultContent": False, **extra}


class ImportTests(unittest.TestCase):
    def setUp(self):
        self.page = sync.INDEX.read_text(encoding="utf-8")

    def test_idempotent_additions(self):
        records = {
            2073: fixture(2073, "Existing entry"),
            900001: fixture(900001, "Industry (MoW)"),
            900002: fixture(900002, "Pre-MoW Yard"),
            900003: fixture(900003, "Ambiguous"),
            900004: fixture(900004, "Not published", status="hidden"),
            900005: fixture(900005, "Restricted", adultContent=True),
        }
        result, added = sync.update(self.page, records)
        self.assertEqual(added, [(900001, "mow"), (900002, "pre"), (900003, "unknown")])
        for mid, mode in added:
            self.assertIn(f'<!-- nexus:{mode} -->\n          <article id="mod-{mid}">', result)
        self.assertNotIn('data-edition="unknown" hidden', result)
        self.assertNotIn('data-filter="unknown" hidden', result)
        self.assertIn(f'>{result.count("<article ")} mods</span>', result)
        self.assertEqual(sync.update(result, records), (result, []))

    def test_untrusted_metadata(self):
        item = fixture(900006, 'A & B "Railway"', summary="&lt;script&gt;bad()&lt;/script&gt;",
                       thumbnailUrl='https://example.org/x.png" onload="bad()')
        _, card = sync.render(item)
        self.assertIn("A &amp; B &quot;Railway&quot;", card)
        self.assertNotIn("<script", card)
        self.assertNotIn("onload", card)
        self.assertIn("?tab=images", card)

    def test_conservative_edition(self):
        for title, summary, expected in [
            ("Addon", "For Maintenance of Way", "mow"),
            ("PRE MOW industry", "", "pre"),
            ("Industry", "Not compatible with MoW", "unknown"),
            ("Industry", "Pre-MoW and MoW files", "unknown"),
            ("Coal Mine", "Adds a new siding", "unknown"),
        ]:
            self.assertEqual(sync.edition(title, summary), expected)

    @patch.object(sync, "PROFILES", {95556538: "BjornS87"})
    @patch.object(sync, "fetch_batch")
    def test_pagination_and_scope(self, fetch):
        def page(mod):
            return {"u95556538": {"totalCount": 2, "nodes": [mod]}}
        fetch.side_effect = [page(fixture(1, "One")), page(fixture(2, "Two"))]
        self.assertEqual(list(sync.get_releases()), [1, 2])
        for bad in (fixture(3, "Wrong game", gameId=1),
                    fixture(4, "Other profile", uploader={"memberId": 1})):
            fetch.side_effect = [page(bad)]
            with self.assertRaises(ValueError):
                sync.get_releases()


if __name__ == "__main__":
    unittest.main()
