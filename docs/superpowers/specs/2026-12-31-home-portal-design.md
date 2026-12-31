# BMR homepage portal

The current mod list becomes `/mods/`. The root is an English-language BMR portal: persistent team announcements followed by eight links (Mods, Assets, News, Switching Guides, Map Tools, Manuals, Bug Reporting, Discord). Retain the original New Year greeting, green/gold scheme and shared navigation. Use existing cleared BMR artwork; no new dependencies.

## Approaches
- Keep the mod list and append navigation cards: simpler, but duplicates the role of a landing page.
- Dedicated portal and mod page (chosen): clean overview; move the Nexus importer target and preserve legacy links.

Keep root `/#assets` and `/#assets/prop=...` operational as before. Route only legacy `/#mod-<numeric ID>` anchors to the corresponding mod page. Do not expose unlisted development tools. Existing news archive, reporting endpoint, filters, mod IDs, image viewer, guide/manual URLs and Nexus schedule remain unchanged.
