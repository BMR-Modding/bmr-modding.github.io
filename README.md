# BMR Modding

Bear Mountain Railway publishes an independent Railroader resource site at [bmr-modding.com](https://bmr-modding.com/). The homepage has team announcements and links to the site's resources. Open [Mods](https://bmr-modding.com/mods/) to browse Maintenance of Way and Pre-MoW releases or filter by uploader. Press the slash key to search by mod, town, freight or Nexus ID. The earlier Bjorn releases have their own section under Pre-MoW. Each entry links to the original Nexus Mods page and uploader profile. The [switching guide](https://bmr-modding.com/guide/) maps ten Railroader layouts and freight routes from Ela to Sylva. The [prop rotation calculator](https://bmr-modding.com/tools/) runs entirely in the browser.

The mod library and both catalogue views follow the browser’s colour preference. Select a cover to enlarge it and open the gallery on Nexus Mods. Images load directly from Nexus Mods, so the covers require an internet connection even during local preview.

Select **Report a bug** from an enlarged cover to include the edition and Nexus ID in the editable mod name. The review screen, GitHub issue and private Discord alert use the same name. Players can also type a mod or pack name without selecting a listing.

## Asset catalogue preview

The [asset catalogue](https://bmr-modding.com/catalogue/) is a separate development preview for Railroader 0.6.3. The December 29 snapshot covers 871 props in nine packs. Building Assets 0.1.98b is a development build. Regional Structures is excluded. The public mod library lists released versions only.

The Assets link opens the catalogue within the home page at #assets. When refreshing the generated standalone catalogue, keep its Mods link pointing to /mods/. The homepage also preserves old #mod-<ID> links by sending them to /mods/#mod-<ID>. The standalone /catalogue/ address remains available. Each card loads its main image and requests the side, rear or top view when selected. The catalogue stores a content hash for each additional WebP image. Keep the preview labels and source versions on each prop when updating the snapshot. Verify that each image path resolves, that direct links such as `#prop=bmr%2Ftank-access-ladder-8m` open the correct card and that saved lists export as CSV.

## Blueprint Library

Under Assets, choose [Blueprint Library](https://bmr-modding.com/#assets/blueprints) to copy a complete Map Editor selection. The first collection includes a 24 m engine shed, a 56 m car hall, a three-bay roundhouse and a full 32-bay ring. The buildings use Railway Facilities 0.1.4b and Placeable Lights 0.1.11a or compatible later versions. Place the tracks and turntable separately.

Select **Submit a blueprint** to paste a prop selection copied with Ctrl+C or choose a JSON file containing that selection. The browser checks the layout locally and shows the credit, pack requirements, notes and part counts. **Send for review** submits the selection to the BMR team. The private review queue accepts up to 200 props and 55,000 bytes of compact JSON. The author receives a reference number. A submission never appears in the public gallery automatically.

The site reads the existing public service settings in `report/service.json`. It checks readiness and uses the Turnstile action `blueprint` with `POST /blueprint`. Keep the browser and service copies of `blueprint.js` identical. The service validates submissions independently.

To add an approved layout, check permission, public credit, dependencies and placement in a clean map. Remove private information. Save the native clipboard JSON in `blueprints/layouts/` and a cleared WebP preview in `blueprints/previews/` with the same lowercase slug. In `blueprints/library.json`, add the layout under the correct collection, author and pack requirements. Include each distinct part label and quantity. Use a new collection for different credits or dependencies. Keep review records, raw submissions and private source files out of Pages.

The initial layouts and previews come from BMR Blueprint Library 0.1.0. The previews use Blender renders and may differ in finish from the installed packs. Run the browser suite below before publishing. It checks the gallery, clipboard fallback, file selection, review and delivery against simulated services.

## Publishing

GitHub Pages serves the root of the main branch. Changes to the site go live after a successful Pages deployment. Keep the Pages domain setting and the CNAME file in sync when a custom domain is enabled.

Use a static web server rooted at this directory to preview the site. No build or package installation is required.

For offline regression checks, run `python3 -B .github/scripts/test_sync_mods.py` and `node --test .github/scripts/test_news.cjs`. The optional browser suite runs with `node --test .github/scripts/test_site.cjs` when Playwright and Chromium are available. Set `BMR_TEST_BROWSER` to use another Chromium executable. The suite serves local files and simulates the news archive, verification and report service. It creates no issues or notifications.

## Railroader News

The [news page](railroader-news/) reads the [public archive](https://github.com/BMR-Modding/BMR-Railroader-News/blob/main/news.json) in the browser. It needs no API keys or write access. The page shows the newest edition first. Use `/railroader-news/#edition=YYYY-MM-DD` for a daily digest and `/railroader-news/#story=story-id` for an individual article. Keep published IDs stable when correcting a story.

The reader expects `schema_version` 1 and an `editions` array. Give each edition a unique Oslo calendar date in `date` and an ordered `items` array. The first matching story leads the page.

| Story field | Content |
| --- | --- |
| `id` | Unique lowercase slug with letters, digits and hyphens, up to 120 characters |
| `category` | New Mods, Mod Updates, Official Game Updates, Modding & Development, or Compatibility Notices |
| `title`, `summary`, `body` | Headline, short introduction and a nonempty array of plain text paragraphs |
| `url` | Direct HTTPS source on Nexus Mods, Railroader, Steam, GitHub or BMR Modding |
| `date`, `creator`, `version` | Original source date in YYYY-MM-DD format, credited creator and version string, when available |
| `image` | Optional object with an approved HTTPS `url`, descriptive `alt` text and a `credit` line |

Use only cleared images from the BMR site or the Nexus image hosts listed in `news.js`. Omit the image if permission is uncertain. The reader falls back to the Bear Mountain Railway yard photo. An empty archive and a failed request have different messages.

For a private review, an external preview tool can inject a JSON script named `preview-data` with an `archive` object and an `images` map from source URLs to local data URLs. Escape less-than signs in that JSON as `\u003c`. Keep the preview file, cached artwork and unpublished reports outside the Pages repository. Check both colour schemes, combined filters, direct links and back navigation before publishing.

## Switching guide

The [switching guide](https://bmr-modding.com/guide/) opens on Whittier Lumber Company. The ten published sheets retain the original numbers 03–10 and 12–13. Each includes track notes, a full-size PNG and a printable A2 PDF. The PDF and PNG links and notes work without JavaScript.

Sheets 08, 09 and 13 use WLC 0.1.35 and East Whittier WLC Yard 0.0.17. Manual pages 5, 15 and 13 link to those sheets respectively. Sheet 09 pairs the manual’s PNG with the matching Revision 5 A2 track map. Sheet 13 uses Scott × WLC Integration 0.1.8. Include the WLC and Yard versions in its filenames when updating the route, even if the integration version stays the same.

Link to a sheet with `/guide/#map-04`, its overview with `/guide/#map-04-overview` or a detail with `/guide/#map-04-b`. Preserve the original `#whittier` and `#sylva` links to sheets 05 and 12. Whittier Central 2.0.11 has a new repair parts siding at O4. The former O4 track now serves O1b. The game calls both O1a and O1b “Stenzel Mfg O1”. Vanilla-ish 1.2.3 still uses O1 for repair parts.

When replacing a sheet, match the PNG and PDF editions. In `guide/index.html` each `data-box` describes the displayed region and each `data-pin` describes a clickable overview label. Both use x, y, width and height in A2 points from the top left. Match the printed letter to the PDF zoom target. Check every panel and label on desktop and mobile, plus shared links, back navigation and both colour schemes. Only the selected image loads on first visit.

## Manuals and guides

The [map patch guide](https://bmr-modding.com/manuals/map-patch/) is a standalone HTML guide for Railroader 0.6.3 Experimental. Its four editor screenshots use the visible regions of the [original v3 PDF](manuals/Railroader-Map-Patch-Guide-v3.pdf). Keep its section IDs stable when updating the guide. Both the Manuals section and Map tools link to it.

The [Whittier Lumber Company operations manual](https://bmr-modding.com/manuals/) covers WLC 0.1.35 beta and East Whittier WLC Yard 0.0.17 on Railroader 0.6.3 (Revision 12, 15 pages). Each HTML section keeps its original PDF page as an anchor, so `/manuals/#page=9` opens the warehouse map without JavaScript. The [page view](manuals/reader.html) shows the original pages one at a time. The [track map](https://bmr-modding.com/manuals/#page=15) links to the interactive sheet, the full-size PNG and the A2 PDF. Both guides share `manuals/guide.css`.

When changing editions, update the web text, table headings and mobile labels, annotated images, page view and PDF together. Regenerate the page previews with `pdftoppm -jpeg -jpegopt quality=90,optimize=y,progressive=y -scale-to 1690 manuals/Whittier-Lumber-Company-Operations-Manual.pdf manuals/whittier-lumber/page`. Check every link and page number against the PDF. Keep the shared `navigation.js` on both manual pages so the skip link moves focus without replacing the page number in the URL.

## Hourly Nexus updates

[Sync Nexus Mods](https://github.com/BMR-Modding/bmr-modding.github.io/actions/workflows/sync-nexus.yml) checks for new public Railroader releases at minute 17 of each hour. GitHub hosts the schedule. It can delay scheduled runs and [disable them after 60 days of repository inactivity](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). Re-enable the workflow in Actions if needed. Use **Run workflow** on main to check immediately and request a fresh Pages build.

The importer queries the [Nexus Mods API](https://graphql.nexusmods.com/) by game and account ID for BjornS87, AShadowbox, Malidene and TechnicallySpeaking. Only published, non-adult listings are eligible. It adds new IDs with the title, summary, uploader, image and original links. It leaves existing entries intact, including earlier releases and shared dependencies. Edit existing cards manually for corrections, updates or withdrawals. A removed card will return if its ID is still eligible on Nexus.

The script looks for explicit edition labels. Ambiguous releases go under **Edition unconfirmed**. Move a confirmed article to the appropriate library in `mods/index.html`, keeping its ID. Preserve the three `nexus:` insertion comments. Hide the unconfirmed section and button again when empty.

Run `python3 -B .github/scripts/test_sync_mods.py` for offline tests and `python3 -B .github/scripts/sync_mods.py --check` to preview additions. A scheduled check with no new IDs makes no commit. A failed query leaves the site untouched. The workflow uses the repository's built-in token to commit only `mods/index.html` and request a Pages build.

## Updating the site

- Edit the dated greeting in `.team-message`. Keep the first paragraph visible and put the rest inside `details`.
- The eight cards share [one WebP image](assets/portal/railway-atlas.webp). Its two columns and four rows follow the links in reading order. If you rearrange the artwork, update the `.scene-*` positions in `portal.css`.
- Verify Nexus links, edition names and dependency minimums against the public release pages. Keep development versions out of the catalog.
- Add new releases to the appropriate section in `mods/index.html`. Use `mod-` followed by the Nexus ID for each article. Keep a shared release in one article with `data-edition="both"`. Update the initial count and uploader options for the static page.
- Use the release’s Nexus thumbnail URLs in `src` and `srcset`, and its full cover URL in `data-full`. Match the game and mod IDs and link the cover to the Images tab. Include descriptive alt text and check the full cover at mobile and desktop sizes.
- Check the guide against the corresponding release before changing track names or instructions. The original BMR screenshots open at full resolution.
- Check all pages at phone and desktop widths. Test negative turns, decimal commas and wraparound at 360 degrees.
- Keep this public repository limited to the website and approved media. Keep private project files, saves, logs and mod distributions outside it.

## Credits

BMR Modding created the branding and guide screenshots. The homepage illustrations were generated with OpenAI ImageGen. Mod covers belong to their respective creators and are served by Nexus Mods. Railroader is developed by Giraffe Lab. The mod pages on Nexus Mods provide releases, contributor credits and installation requirements.
