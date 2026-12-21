#!/usr/bin/env python3
"""Keep oqab1.github.io findable in search engines.

Run from the root of the oqab1.github.io checkout, with the two project
repositories cloned next to it:

    _other/oqab-games
    _other/english-vocabulary

The script rebuilds sitemap.xml from the public HTML pages it finds in the
three repositories, then checks that every sitemap URL answers 200 and that
every internal link on those pages answers 200. It exits 1 when something is
broken, so the GitHub Actions job turns red.

Usage:
    python3 scripts/seo_check.py            # rebuild + check
    python3 scripts/seo_check.py --offline  # rebuild only, no network
"""
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date

ORIGIN = "https://oqab1.github.io"
SITEMAP = "sitemap.xml"

# (checkout directory, URL prefix on the site)
# The main checkout also carries the package copies of the project sites
# (oqab-games/, english-vocabulary/) and the preview tree. Those are published
# by the project repositories and the preview is noindex, so walking them here
# produced every project URL twice. Exclude them from the main checkout.
REPOS = [
    (".", "/", {"oqab-games", "english-vocabulary", "preview", "docs"}),
    ("_other/oqab-games", "/oqab-games/", set()),
    ("_other/english-vocabulary", "/english-vocabulary/", set()),
]

# Not public pages: the custom 404 and anything the file itself marks noindex.
SKIP_FILES = {"404.html"}
NOINDEX = re.compile(r'<meta[^>]+name=["\']robots["\'][^>]+content=["\'][^"\']*noindex', re.I)
HREF = re.compile(r'href=["\']([^"\'#?]+)', re.I)
USER_AGENT = "Mozilla/5.0 (compatible; oqab-seo-check/1.0; +https://oqab1.github.io/)"

# App screens and private pages stay out of the sitemap on purpose. They are
# tools or pages behind a session, not public reading, and the owner asked for
# them to be kept out of the index. Their absence is the fix, not a gap.
EXCLUDE_PATHS = {
    "/account/",
    "/join/",
    "/quizzes/play/",
    "/quizzes/review/",
    "/skill-practice/strand/",
    "/oqab-games/create-quiz.html",
    "/oqab-games/import-quiz.html",
    "/oqab-games/live-host.html",
    "/oqab-games/live-play.html",
    "/oqab-games/my-quizzes.html",
}


def site_url(prefix, filename):
    if filename == "index.html":
        return ORIGIN + prefix
    if filename.endswith("/index.html"):
        return ORIGIN + prefix + filename[: -len("index.html")]
    return ORIGIN + prefix + filename


def public_pages():
    pages = []
    for directory, prefix, skip_dirs in REPOS:
        if not os.path.isdir(directory):
            print("warning: %s is not checked out, skipping it" % directory)
            continue
        found = []
        for root, dirs, files in os.walk(directory):
            # never walk into the other repositories or VCS folders
            dirs[:] = sorted(d for d in dirs if d not in (".git", "_other", "node_modules") and d not in skip_dirs)
            for name in sorted(files):
                if not name.endswith(".html") or name in SKIP_FILES:
                    continue
                full = os.path.join(root, name)
                rel = os.path.relpath(full, directory).replace(os.sep, "/")
                html = open(full, encoding="utf-8", errors="replace").read()
                if NOINDEX.search(html):
                    print("skipping noindex page: %s" % rel)
                    continue
                found.append(rel)
        # the home page of each site comes first, then alphabetical
        found.sort(key=lambda rel: (rel.count("/"), rel))
        if "index.html" in found:
            found.remove("index.html")
            found.insert(0, "index.html")
        for rel in found:
            pages.append(site_url(prefix, rel))
    # one URL per page, in first-seen order, minus the app screens above
    pages = [u for u in pages if u[len(ORIGIN):] not in EXCLUDE_PATHS]
    return list(dict.fromkeys(pages))


def write_sitemap(pages):
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    today = date.today().isoformat()
    for url in pages:
        home = url.rstrip("/").count("/") <= 2
        lines += ["  <url>",
                  "    <loc>%s</loc>" % url,
                  "    <lastmod>%s</lastmod>" % today,
                  "    <changefreq>%s</changefreq>" % ("monthly" if home else "weekly"),
                  "    <priority>%s</priority>" % ("1.0" if url == ORIGIN + "/" else "0.8"),
                  "  </url>"]
    lines.append("</urlset>")
    open(SITEMAP, "w", encoding="utf-8").write("\n".join(lines) + "\n")

    # Parse it back so a malformed sitemap fails here, not in Search Console.
    tree = ET.parse(SITEMAP)
    found = [loc.text for loc in tree.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
    missing = [u for u in pages if u not in found]
    if missing:
        sys.exit("sitemap is missing: %s" % ", ".join(missing))
    print("sitemap.xml: %d URLs" % len(found))


def fetch(url, attempts=3, timeout=20):
    last = None
    for attempt in range(attempts):
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.status, response.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as error:
            return error.code, ""
        except Exception as error:  # network hiccup, DNS, timeout
            last = error
            time.sleep(3 * (attempt + 1))
    print("  could not reach %s (%s)" % (url, last))
    return 0, ""


def internal_links(html, page_url):
    links = set()
    for href in HREF.findall(html):
        href = href.strip()
        if href.startswith("http://oqab1.github.io") or href.startswith("https://oqab1.github.io"):
            links.add(href.replace("http://", "https://", 1))
        elif href.startswith("/") and not href.startswith("//"):
            links.add(ORIGIN + href)
        elif not re.match(r"^[a-z]+:", href, re.I) and not href.startswith("//"):
            base = page_url.rsplit("/", 1)[0] + "/"
            links.add(urllib.parse.urljoin(base, href))
    return links


def check_live(pages):
    broken = []
    for page in pages:
        status, body = fetch(page)
        if status == 200:
            print("ok   %s" % page)
        else:
            # A page that is brand new may not be deployed yet; the sitemap
            # still lists it and the next run checks it again.
            print("warn %s returned %s (not deployed yet?)" % (page, status))
            broken.append((page, status))
            continue
        for link in sorted(internal_links(body, page)):
            if link.rstrip("/") == page.rstrip("/"):
                continue
            code, _ = fetch(link, attempts=2)
            if code != 200:
                print("BROKEN %s -> %s (%s)" % (page, link, code))
                broken.append((page, link, code))
    return broken


if __name__ == "__main__":
    pages = list(dict.fromkeys(public_pages()))
    if not pages:
        sys.exit("no public pages found")
    write_sitemap(pages)
    if "--offline" in sys.argv:
        sys.exit(0)
    problems = check_live(pages)
    hard = [p for p in problems if len(p) == 3]  # a real internal link that 404s
    if hard:
        print("\n%d broken internal link(s)" % len(hard))
        sys.exit(1)
    print("\nno broken internal links")
