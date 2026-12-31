"""Append newly published Railroader releases to the BMR Pages library."""

import argparse
import html
import json
import re
import time
import urllib.request
from pathlib import Path

INDEX = Path(__file__).resolve().parents[2] / "mods" / "index.html"
PROFILES = {
    95556538: "BjornS87",
    4845135: "AShadowbox",
    65370791: "Malidene",
    96500503: "TechnicallySpeaking",
}
GAME = 5982
API = "https://api.nexusmods.com/v2/graphql"
FIELDS = """modId name status gameId adultContent createdAt summary
            uploader { memberId name } modCategory { name }
            thumbnailUrl thumbnailLargeUrl pictureUrl"""


def fetch_batch(offsets):
    # Combine all four profiles into a single public query in the usual case.
    queries = []
    for member, offset in offsets.items():
        queries.append(f"""
          u{member}: mods(filter: {{
            uploaderId: {{value:"{member}",op:EQUALS}},
            gameId: {{value:"{GAME}",op:EQUALS}}
          }}, count:50, offset:{offset}) {{ totalCount nodes {{ {FIELDS} }} }}
        """)
    data = json.dumps({"query": "query BmrReleases {" + "".join(queries) + "}"}).encode()
    request = urllib.request.Request(API, data=data, headers={
        "Content-Type": "application/json",
        "User-Agent": "BMR-Modding-Website/1.0 (+https://bmr-modding.com/)",
    })
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                result = json.load(response)
            if result.get("errors") or not result.get("data"):
                raise ValueError("Incomplete Nexus response")
            return result["data"]
        except (OSError, ValueError):
            if attempt == 2:
                raise
            time.sleep(5 * (attempt + 1))


def get_releases():
    offsets = dict.fromkeys(PROFILES, 0)
    releases = {}
    while offsets:
        batch = fetch_batch(offsets)
        for member, offset in list(offsets.items()):
            page = batch[f"u{member}"]
            nodes, total = page["nodes"], page["totalCount"]
            if not isinstance(nodes, list) or type(total) is not int:
                raise ValueError("Invalid Nexus page")
            if offset + len(nodes) > total or (not nodes and total != 0):
                raise ValueError("Unexpected Nexus page size")
            for mod in nodes:
                if mod["uploader"]["memberId"] != member or mod["gameId"] != GAME:
                    raise ValueError("Unexpected Nexus profile or game")
                mid = mod["modId"]
                if type(mid) is not int or mid <= 0 or mid in releases:
                    raise ValueError("Invalid or repeated Nexus ID")
                releases[mid] = mod
            offsets[member] += len(nodes)
            if offsets[member] == total:
                del offsets[member]
    return releases


def edition(title, summary):
    # Require clear labels. Dates, maps and DLL requirements do not establish an edition.
    label = r"(?:mow|maintenance\s+of\s+way)"
    pre = rf"\bpre[\s-]*{label}\b"
    text = re.sub(r"[‐‑‒–—]", "-", f"{title} {summary}".lower())
    if re.search(r"\b(?:not|except|incompatible|unsupported|without|isn't|doesn't)\b", text):
        return "unknown"
    if re.search(pre, text):
        return "unknown" if re.search(rf"\b{label}\b", re.sub(pre, "", text)) else "pre"
    if re.search(r"\bmow\b", title, re.I) or re.search(
        rf"\b(?:for|requires|supports|edition|version)\s*:?\s*(?:railroader\s+)?{label}\b", text
    ) or re.search(rf"[\[(]\s*{label}\s*[\])]", text):
        return "mow"
    return "unknown"


def clean(value):
    # Bracketed labels such as [MoW] are part of the release name.
    text = re.sub(
        r"<[^>]*>|\[/?(?:b|i|u|s|color|size|font|url|img|list|\*|quote|code|spoiler|center|left|right)"
        r"(?:=[^\]]*)?\]", " ", value or "", flags=re.I,
    )
    return " ".join(html.unescape(text).split())


def picture(mod, name):
    mid = mod["modId"]
    small, large, full = (mod.get(key) or "" for key in ("thumbnailUrl", "thumbnailLargeUrl", "pictureUrl"))
    base = f"https://staticdelivery.nexusmods.com/mods/{GAME}/images/"
    extension = r"[\w.-]+\.(?:png|jpe?g|webp|gif)"
    def valid(url, prefix):
        return bool(re.fullmatch(re.escape(prefix) + extension, url, re.I))
    gallery = f"https://www.nexusmods.com/railroader/mods/{mid}?tab=images"
    if not valid(small, f"{base}thumbnails/{mid}/"):
        return f'<a class="gallery-link" href="{gallery}">View images on Nexus Mods</a>'
    if not valid(full, f"{base}{mid}/"):
        full = small
    srcset = ""
    if valid(large, f"https://images.nexusmods.com/mod-images/{GAME}/t/large/{str(mid)[:2]}/{mid}/"):
        srcset = f' srcset="{small} 385w, {large} 622w" sizes="(max-width: 36rem) 94vw, (max-width: 60rem) 46vw, 31vw"'
    return f"""<a class="photo" href="{gallery}" data-full="{full}" aria-label="View image for {name} on Nexus Mods">
              <img src="{small}"{srcset} width="385" height="216" alt="{name} cover" loading="lazy" decoding="async" referrerpolicy="no-referrer">
            </a>"""


def render(mod):
    mid = mod["modId"]
    user = PROFILES[mod["uploader"]["memberId"]]
    title, summary = clean(mod["name"]), clean(mod["summary"])
    if not title:
        raise ValueError(f"Missing title for {mid}")
    mode = edition(title, summary)
    name = html.escape(title)
    category = html.escape(clean((mod.get("modCategory") or {}).get("name")) or "Railroader")
    description = html.escape(summary or "See the release page on Nexus Mods for details.")
    return mode, f"""          <article id="mod-{mid}">
            {picture(mod, name)}
            <p class="kicker">{category}</p>
            <h3>{name}</h3>
            <p>{description}</p>
            <div class="actions">
              <a class="uploader" href="https://www.nexusmods.com/profile/{user}/mods?gameId={GAME}" aria-label="{user} on Nexus Mods">{user}</a>
              <a class="download" href="https://www.nexusmods.com/railroader/mods/{mid}" aria-label="Nexus Mods — {name}">Nexus Mods ↗</a>
            </div>
          </article>"""


def update(page, releases):
    ids = [int(n) for n in re.findall(r'<article id="mod-(\d+)"', page)]
    if not ids or len(set(ids)) != len(ids) or len(ids) != page.count("<article "):
        raise ValueError("Check existing mod IDs")
    added = []
    for mid, mod in sorted(releases.items(), key=lambda pair: pair[1]["createdAt"]):
        if mid in ids or mod["status"] != "published" or mod["adultContent"] is not False:
            continue
        mode, card = render(mod)
        marker = f"<!-- nexus:{mode} -->"
        if page.count(marker) != 1:
            raise ValueError(f"Missing or duplicate {mode} insertion point")
        page = page.replace(marker, marker + "\n" + card)
        if mode == "unknown":
            page = page.replace('data-edition="unknown" hidden', 'data-edition="unknown"')
            page = page.replace('data-filter="unknown" hidden', 'data-filter="unknown"')
        added.append((mid, mode))
    if added:
        count = len(ids) + len(added)
        page, changed = re.subn(r'(?<=aria-live="polite">)\d+ mods(?=</span>)', f"{count} mods", page)
        if changed != 1 or page.count("<article ") != count:
            raise ValueError("Inconsistent mod count")
    return page, added


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Preview additions without writing files")
    args = parser.parse_args()
    releases = get_releases()
    output, additions = update(INDEX.read_text(encoding="utf-8"), releases)
    print(f"Checked {len(releases)} releases from {len(PROFILES)} profiles. New entries: {additions}")
    if additions and not args.check:
        INDEX.write_text(output, encoding="utf-8")
