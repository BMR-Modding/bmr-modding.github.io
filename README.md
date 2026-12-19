# BMR Modding

Bear Mountain Railway publishes an independent Railroader resource site at [bmr-modding.com](https://bmr-modding.com/). Browse Maintenance of Way and Pre-MoW releases or filter by uploader. Press the slash key to search by mod, town, freight or Nexus ID. The earlier Bjorn releases have their own section under Pre-MoW. Each entry links to the original Nexus Mods page and uploader profile. The [switching guide](https://bmr-modding.com/guide/) covers Stenzel Manufacturing and Scott Tie Plant. The [prop rotation calculator](https://bmr-modding.com/tools/) runs entirely in the browser.

The site follows the browser’s colour preference on all pages. Select a cover to enlarge it and open the gallery on Nexus Mods. Images load directly from Nexus Mods, so the covers require an internet connection even during local preview.

## Publishing

GitHub Pages serves the root of the main branch. Changes to the site go live after a successful Pages deployment. Keep the Pages domain setting and the CNAME file in sync when a custom domain is enabled.

Use a static web server rooted at this directory to preview the site. No build or package installation is required.

## Updating the site

- Verify Nexus links, edition names and dependency minimums against the public release pages. Keep development versions out of the catalog.
- Add new releases to the appropriate section in `index.html`. Use `mod-` followed by the Nexus ID for each article. Keep a shared release in one article with `data-edition="both"`. Update the initial count and uploader options for the static page.
- Use the release’s Nexus thumbnail URLs in `src` and `srcset`, and its full cover URL in `data-full`. Match the game and mod IDs and link the cover to the Images tab. Include descriptive alt text and check the full cover at mobile and desktop sizes.
- Check the guide against the corresponding release before changing track names or instructions. The original BMR screenshots open at full resolution.
- Check all three pages at phone and desktop widths. Test negative turns, decimal commas and wraparound at 360 degrees.
- Keep this public repository limited to the website and approved media. Keep private project files, saves, logs and mod distributions outside it.

## Credits

BMR Modding created the branding and guide screenshots. Mod covers belong to their respective creators and are served by Nexus Mods. Railroader is developed by Giraffe Lab. The mod pages on Nexus Mods provide releases, contributor credits and installation requirements.
