"""Check the public catalogue's instrument links and local media before deployment."""
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

INSTRUMENTS = "https://tihulu.github.io/Tihulu-Trackpad-M-Mouse-Instrument/"
ROUTES = ["camera/drums.html", "camera/", "gamepad-studio/", "scale-piano/", "mobile-studio/", ""]


class Catalogue(HTMLParser):
    def __init__(self):
        super().__init__()
        self.cards = []
        self.assets = []
        self.in_card = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "article":
            self.in_card = "card" in attrs.get("class", "").split()
        if self.in_card and tag == "a":
            self.cards.append(attrs["href"])
        if tag in ("img", "script"):
            self.assets.append(attrs["src"])
        if tag == "link" and attrs.get("rel") in ("stylesheet", "preload"):
            self.assets.append(attrs["href"])

    def handle_endtag(self, tag):
        if tag == "article":
            self.in_card = False


root = Path(sys.argv[1])
catalogue = Catalogue()
catalogue.feed((root / "index.html").read_text(encoding="utf-8"))
if sorted(catalogue.cards) != sorted(INSTRUMENTS + route for route in ROUTES):
    sys.exit("The catalogue must link to all six existing instrument addresses.")
for asset in catalogue.assets:
    url = urlsplit(asset)
    if url.netloc or url.scheme or not (root / url.path).is_file():
        sys.exit(f"Missing local catalogue asset: {asset}")
print("Verified all six instrument addresses and local catalogue assets.")
