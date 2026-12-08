#!/usr/bin/env python3
"""Regenerate planner WebP icons from the Satisfactory Wiki.

Run with Python 3 and Pillow (tested with Pillow 12.1.1):
    python3 tools/gamedata/fetch-icons.py
"""

import io
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
WIKI = "https://satisfactory.wiki.gg"
DESTINATION = ROOT / "apps/web/public/planer"

# Wiki pages that cover several machines or item variants use one shared preview.
IMAGE_FILES = {
    "Build_FrackingExtractor_C": "Resource Well Extractor.png",
    "Build_MinerMk2_C": "Miner Mk.2.png",
    "Build_MinerMk3_C": "Miner Mk.3.png",
    "Desc_CartridgeChaos_C": "Turbo Rifle Ammo.png",
    "Desc_CartridgeSmartProjectile_C": "Homing Rifle Ammo.png",
    "Desc_CartridgeStandard_C": "Rifle Ammo.png",
    "Desc_Crystal_mk2_C": "Yellow Power Slug.png",
    "Desc_Crystal_mk3_C": "Purple Power Slug.png",
    "Desc_Filter_C": "Gas Filter.png",
    "Desc_GolfCartGold_C": "Golden Factory Cart.png",
    "Desc_HatcherParts_C": "Hatcher Remains.png",
    "Desc_HazmatFilter_C": "Iodine-Infused Filter.png",
    "Desc_HogParts_C": "Hog Remains.png",
    "Desc_NobeliskCluster_C": "Cluster Nobelisk.png",
    "Desc_NobeliskExplosive_C": "Nobelisk.png",
    "Desc_NobeliskGas_C": "Gas Nobelisk.png",
    "Desc_NobeliskNuke_C": "Nuke Nobelisk.png",
    "Desc_NobeliskShockwave_C": "Pulse Nobelisk.png",
    "Desc_Rebar_Explosive_C": "Explosive Rebar.png",
    "Desc_Rebar_Spreadshot_C": "Shatter Rebar.png",
    "Desc_Rebar_Stunshot_C": "Stun Rebar.png",
    "Desc_Snow_C": "Actual Snow.png",
    "Desc_SpikedRebar_C": "Iron Rebar.png",
    "Desc_SpitterParts_C": "Spitter Remains.png",
    "Desc_StingerParts_C": "Stinger Remains.png",
    # The wiki uses the same cartridge icon for all four days.
    "Desc_XmasDataCartridge1_C": "FICSMAS Data Cartridge.png",
    "Desc_XmasDataCartridge2_C": "FICSMAS Data Cartridge.png",
    "Desc_XmasDataCartridge3_C": "FICSMAS Data Cartridge.png",
    "Desc_XmasDataCartridge4_C": "FICSMAS Data Cartridge.png",
}


class WikiImage(HTMLParser):
    url = None

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "meta" and attributes.get("property") == "og:image":
            self.url = attributes.get("content")


def fetch(url):
    request = Request(url, headers={"User-Agent": "IBSO-OS planner icon importer"})
    with urlopen(request, timeout=20) as response:
        return response.read()


def source_url(class_name, name):
    if filename := IMAGE_FILES.get(class_name):
        return f"{WIKI}/images/{quote(filename.replace(' ', '_'))}"

    title = quote(name.replace(" ", "_"))
    page = WikiImage()
    page.feed(fetch(f"{WIKI}/wiki/{title}").decode())
    if page.url:
        url = urlsplit(page.url)
        if (
            url.scheme == "https"
            and url.netloc == "satisfactory.wiki.gg"
            and url.path.startswith("/images/")
            and not url.path.startswith("/images/Site-logo.")
        ):
            return page.url
    # FICSMAS items are listed with individual icons on the shared event page.
    return f"{WIKI}/images/{title}.png"


def get_icon(entry):
    class_name, name, size = entry
    try:
        url = source_url(class_name, name)
        with Image.open(io.BytesIO(fetch(url))) as source:
            image = source.convert("RGBA")
            image.thumbnail((size, size), Image.Resampling.LANCZOS)
            output = io.BytesIO()
            image.save(output, "WEBP", quality=85, method=6)
            return class_name, output.getvalue(), None
    except HTTPError as error:
        if error.code == 404:
            return class_name, None, f"Wiki meldet HTTP {error.code}"
        raise


def main():
    data = json.loads((ROOT / "packages/shared/src/gamedata/data.json").read_text())
    entries = [
        (class_name, item["nameEn"], 64) for class_name, item in data["items"].items()
    ]
    entries.extend(
        (class_name, data["buildings"][class_name]["nameEn"], 128)
        for class_name in sorted(
            data["machines"].keys() | data["extraction"].keys() | data["generators"].keys()
        )
    )
    try:
        with ThreadPoolExecutor(max_workers=3) as pool:
            results = list(pool.map(get_icon, entries))
    except (URLError, TimeoutError) as error:
        sys.exit(f"Wiki-Abruf fehlgeschlagen: {error}")

    total = sum(len(icon) for _, icon, _ in results if icon is not None)
    if total > 5_000_000:
        sys.exit(f"Bildpaket überschreitet 5 MB ({total} Bytes).")

    DESTINATION.mkdir(parents=True, exist_ok=True)
    for class_name, icon, reason in results:
        path = DESTINATION / f"{class_name}.webp"
        if icon is None:
            path.unlink(missing_ok=True)
            print(f"Fehlt: {class_name} ({reason})")
        else:
            path.write_bytes(icon)
    print(f"{sum(icon is not None for _, icon, _ in results)}/{len(entries)} Bilder, {total} Bytes")


if __name__ == "__main__":
    main()
