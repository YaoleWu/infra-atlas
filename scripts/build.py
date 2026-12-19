"""Validate the checked-in references and package a self-contained static shell."""
import json
from pathlib import Path
import shutil

from sources import ROOT, sources

DIST = ROOT / "dist"
MODULES = ROOT / "node_modules"
WEB = ("index.html", "app.js", "ui.js", "reader.js", "library.js", "chip.js",
       "search.js", "links.js", "style.css", "reader.css", "logo.svg")
DATA = ("catalog.json", "paths.json", "keywords.json")
VENDOR = {
    "markdown.js": "markdown-it/dist/browser/markdown-it.umd.min.js",
    "purify.js": "dompurify/dist/purify.min.js",
    "texmath.js": "markdown-it-texmath/texmath.js",
    "katex.js": "katex/dist/katex.min.js",
    "katex.css": "katex/dist/katex.min.css",
    "syntax.js": "@highlightjs/cdn-assets/highlight.min.js",
    "icons.svg": "lucide-static/sprite.svg",
}


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def validate():
    catalog, paths, keywords = (load(ROOT / "data" / name) for name in DATA)
    pins = sources()
    if catalog["sources"] != pins:
        raise ValueError("Submodule revisions changed. Regenerate the catalog with npm run index.")
    docs = catalog["docs"]
    ids = set()
    for doc in docs:
        key = doc["id"]
        if (doc["source"] not in pins or not key.startswith(doc["source"] + "/")
                or key in ids or ".." in Path(key).parts):
            raise ValueError(f"Invalid document reference: {key}")
        ids.add(key)
    linked = {key for topic in paths for key in topic["ids"]}
    articles = catalog["articles"]
    linked.update(a["lesson"] for a in articles if a["lesson"])
    if linked - ids:
        raise ValueError(f"Unresolved lessons: {linked - ids}")
    if any(not (0 <= i < len(docs)) for indexes in keywords.values() for i in indexes):
        raise ValueError("Search index has a reference outside the catalog")
    print(f"Validated {len(pins)} courses, {len(docs)} documents, {len(paths)} paths, "
          f"{len(articles)} article links and {len(keywords)} search terms.")


def build():
    validate()
    if DIST.exists():
        shutil.rmtree(DIST)
    (DIST / "data").mkdir(parents=True)
    vendor = DIST / "vendor"
    vendor.mkdir()
    for name in WEB:
        shutil.copyfile(ROOT / "web" / name, DIST / name)
    for name in DATA:
        shutil.copyfile(ROOT / "data" / name, DIST / "data" / name)
    for filename, src in VENDOR.items():
        shutil.copyfile(MODULES / src, vendor / filename)
    shutil.copytree(MODULES / "katex/dist/fonts", vendor / "fonts")
    for package in load(ROOT / "package-lock.json")["packages"]:
        if not package:
            continue
        directory = ROOT / package
        for f in directory.iterdir():
            if f.is_file() and f.name.lower().startswith(("license", "licence", "notice")):
                dest = vendor / "licenses" / directory.relative_to(MODULES) / f.name
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(f, dest)
    print("Built dist/")


if __name__ == "__main__":
    build()
