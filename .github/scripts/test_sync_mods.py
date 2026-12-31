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

    def test_importer_writes_only_the_mod_catalogue(self):
        self.assertEqual(sync.INDEX.relative_to(sync.INDEX.parents[1]).as_posix(), "mods/index.html")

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

    def test_render_preserves_labels_but_removes_formatting(self):
        for title, expected_title, edition in [
            ("[BMR] Yard [MoW]", "[BMR] Yard [MoW]", "mow"),
            ("Yard (MoW)", "Yard (MoW)", "mow"),
            ("[b]Yard[/b] [Pre-MoW]", "Yard [Pre-MoW]", "pre"),
            ("Yard [MoW] [Pre-MoW]", "Yard [MoW] [Pre-MoW]", "unknown"),
            ("[Beta] Yard", "[Beta] Yard", "unknown"),
        ]:
            with self.subTest(title=title):
                mod = fixture(900007, title, summary="[COLOR=red][i]Use <b>forks</b>[/i][/COLOR]")
                mode, card = sync.render(mod)
                self.assertEqual(mode, edition)
                self.assertIn(f"<h3>{expected_title}</h3>", card)
                self.assertIn("<p>Use forks</p>", card)

    def test_render_recognizes_bracketed_edition_in_summary(self):
        mode, card = sync.render(fixture(900008, "Yard", summary="[b][MoW][/b] only"))
        self.assertEqual(mode, "mow")
        self.assertIn("<p>[MoW] only</p>", card)

    @patch.object(sync, "PROFILES", {4845135: "AShadowbox", 95556538: "BjornS87"})
    @patch.object(sync, "fetch_batch")
    def test_empty_profile_allows_other_profiles_to_finish(self, fetch):
        fetch.side_effect = [
            {"u4845135": {"totalCount": 0, "nodes": []},
             "u95556538": {"totalCount": 2, "nodes": [fixture(1, "One")]}},
            {"u95556538": {"totalCount": 2, "nodes": [fixture(2, "Two")]}},
        ]
        self.assertEqual(list(sync.get_releases()), [1, 2])

    @patch.object(sync, "PROFILES", {95556538: "BjornS87"})
    @patch.object(sync, "fetch_batch")
    def test_rejects_malformed_or_incomplete_pages(self, fetch):
        for total, nodes in [
            (0, None), (0, {}), (False, []), (1, []), (0, [fixture(1, "One")]),
            (True, [fixture(1, "One")]),
        ]:
            with self.subTest(total=total, nodes=nodes):
                fetch.side_effect = [{"u95556538": {"totalCount": total, "nodes": nodes}}]
                with self.assertRaises(ValueError):
                    sync.get_releases()

        fetch.side_effect = [
            {"u95556538": {"totalCount": 2, "nodes": [fixture(1, "One")]}},
            {"u95556538": {"totalCount": 2, "nodes": []}},
        ]
        with self.assertRaises(ValueError):
            sync.get_releases()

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
