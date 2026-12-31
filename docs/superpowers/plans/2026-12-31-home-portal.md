# BMR homepage portal Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement task-by-task. Steps use checkbox syntax.

**Goal:** Publish a responsive portal with a separate existing mod catalogue.
**Architecture:** Static root HTML + portal CSS; mod catalogue copied to /mods/; old mod anchors routed by the root script. Nexus importer and report lookup use /mods/.
**Tech Stack:** HTML, CSS, vanilla JS, Python, Node/Playwright.
**Spec:** docs/superpowers/specs/2026-12-31-home-portal-design.md

## Global Constraints
- Preserve all mod IDs, existing filters and direct URLs; preserve asset embed/deep links.
- Keep user-approved greeting, public English copy, BMR branding and existing cleared media.
- No public link to unlisted development pages or publishing changes to news/reporting services.

## Review Focus
- Legacy mod fragment and asset fragment routing.
- Report lookup still retrieves both editions.
- Nexus insertion points and count remain valid on the new path.
- Keyboard navigation, mobile width, light and dark.
- All eight cards link to the intended pages or official community.

## Tasks
- [ ] Add failing browser cases for cards, navigation, old mod anchors and filter behavior; add importer path check. Run red.
- [ ] Move catalogue to mods/index.html; adjust relative paths, nav and report lookup; update importer and workflow; preserve the root asset iframe and route old mod anchors. Add portal HTML/CSS and existing image references.
- [ ] Run importer, news and browser suites; check desktop/mobile rendering and all links. Update README.
- [ ] Open PR, wait for CodeQL checks, merge and verify Pages/live content.
