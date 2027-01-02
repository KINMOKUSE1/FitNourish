"""Fetch original openly licensed library references and retain attribution."""

import html
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "frontend/public/library-media"
DEST.mkdir(parents=True, exist_ok=True)
headers = {"User-Agent": "FitNourishLocalDesign/1.0 (local reference assets)"}


def get(url):
    return urllib.request.urlopen(
        urllib.request.Request(url, headers=headers), timeout=60
    )


assets = []
foods = [
    ("oats", "File:Elovena oatmeal porridge.jpg", ["燕麦粥"]),
    ("rice", "File:Bowl of Cooked Brown Rice.jpg", ["糙米饭"]),
    (
        "broccoli",
        "File:Liat Portal for Foodie Disorder - Steamed Broccoli.jpg",
        ["西兰花"],
    ),
    ("chicken", "File:Grilled Chicken Breast with Sauteed Vegetables.jpg", ["鸡胸肉"]),
    ("plain-yogurt", "File:Plain Yogurt.jpg", ["原味酸奶"]),
    ("cooked-salmon", "File:Cooked salmon steak.jpeg", ["三文鱼"]),
    ("apple", "File:Apple-001.jpg", ["苹果", "[示例] 苹果"]),
]
for key, title, match in foods:
    q = urllib.parse.urlencode(
        {
            "action": "query",
            "titles": title,
            "prop": "imageinfo",
            "iiprop": "url|extmetadata",
            "format": "json",
        }
    )
    d = json.load(get("https://commons.wikimedia.org/w/api.php?" + q))
    page = next(iter(d["query"]["pages"].values()))
    im = page["imageinfo"][0]
    meta = im["extmetadata"]
    url = im["url"].split("?")[0]
    suffix = Path(urllib.parse.urlparse(url).path).suffix
    original = get(url).read()
    filename = key + suffix
    (DEST / filename).write_bytes(original)

    def strip(value):
        return html.unescape(re.sub("<[^>]*>", "", value or ""))

    assets.append(
        {
            "key": key,
            "kind": "food",
            "match": match,
            "images": ["/library-media/" + filename],
            "title": title[5:],
            "author": strip(meta.get("Artist", {}).get("value")),
            "license": meta.get("LicenseShortName", {}).get("value"),
            "licenseUrl": meta.get("LicenseUrl", {}).get("value")
            or im["descriptionurl"],
            "source": im["descriptionurl"],
            "originalUrl": url,
            "note": (
                "Original image retained; displayed w"
                "ith CSS object-fit. A reference phot"
                "o, not a portion measurement."
            ),
        }
    )
    print(key, len(original), assets[-1]["license"], flush=True)
# Verified original Commons exercise assets. Keep single-pose files single.
for key, title, filename, match, note in [
    (
        "push-up",
        "File:Push-ups-1.png",
        "push-up-1.png",
        ["俯卧撑", "[示例] 俯卧撑"],
        (
            "One original starting-position illus"
            "tration by Everkinetic. No image mod"
            "ifications. This asset contains one "
            "pose, not a two-pose sequence."
        ),
    ),
    (
        "plank",
        "File:Plank exercise.svg",
        "plank.svg",
        ["平板支撑", "[示例] 平板支撑"],
        (
            "Original SVG retained without modifi"
            "cation. Forearms and toes support a "
            "regular front plank; not a side plan"
            "k or a straight-arm variant."
        ),
    ),
]:
    q = urllib.parse.urlencode(
        {
            "action": "query",
            "titles": title,
            "prop": "imageinfo",
            "iiprop": "url|extmetadata",
            "format": "json",
        }
    )
    d = json.load(get("https://commons.wikimedia.org/w/api.php?" + q))
    im = next(iter(d["query"]["pages"].values()))["imageinfo"][0]
    meta = im["extmetadata"]
    url = im["url"].split("?")[0]
    (DEST / filename).write_bytes(get(url).read())

    def strip(value):
        return html.unescape(re.sub("<[^>]*>", "", value or ""))

    assets.append(
        {
            "key": key,
            "kind": "exercise",
            "match": match,
            "images": ["/library-media/" + filename],
            "title": title[5:],
            "author": strip(meta.get("Artist", {}).get("value")),
            "license": meta.get("LicenseShortName", {}).get("value"),
            "licenseUrl": meta.get("LicenseUrl", {}).get("value")
            or im["descriptionurl"],
            "source": im["descriptionurl"],
            "originalUrl": url,
            "note": note,
        }
    )
    print(key, assets[-1]["license"], flush=True)
# This original photo is licensed directly by Pexels; no conversion or cropping.
olive = {
    "key": "olive-oil-pouring",
    "kind": "food",
    "match": ["橄榄油", "[示例] 橄榄油"],
    "images": ["/library-media/olive-oil-pouring.jpg"],
    "title": "Bowl Being Poured With Yellow Liquid",
    "author": "Pixabay (Pexels contributor)",
    "license": "Pexels License",
    "licenseUrl": "https://www.pexels.com/license/",
    "source": "https://www.pexels.com/photo/bowl-being-poured-with-yellow-liquid-33783/",
    "originalUrl": "https://images.pexels.com/photos/33783/olive-oil-salad-dressing-cooking-olive.jpg",
    "note": (
        "Original 5472 x 3648 photograph reta"
        "ined without modification. Olive oil"
        " pours into a clear glass bowl besid"
        "e olives. Used to illustrate olive o"
        "il inside the app, not redistributed"
        " as stock photography."
    ),
}
(DEST / "olive-oil-pouring.jpg").write_bytes(get(olive["originalUrl"]).read())
assets.append(olive)
images = json.load(get("https://wger.de/api/v2/exerciseimage/?limit=500"))["results"]
licenses = {
    entry["id"]: entry
    for entry in json.load(get("https://wger.de/api/v2/license/"))["results"]
}
for key, ids, match in [
    ("dumbbell-bench", [113, 114], ["哑铃卧推"]),
    ("dumbbell-press", [173, 174], ["哑铃肩推"]),
    ("seated-row", [144, 143], ["坐姿划船"]),
    ("biceps-curl", [19, 20], ["站姿弯举", "杠铃弯举"]),
]:
    chosen = [next(x for x in images if x["id"] == i) for i in ids]
    local = []
    for n, item in enumerate(chosen):
        suffix = Path(urllib.parse.urlparse(item["image"]).path).suffix
        filename = f"{key}-{n + 1}{suffix}"
        (DEST / filename).write_bytes(get(item["image"]).read())
        local.append("/library-media/" + filename)
    item = chosen[0]
    lic = licenses[item["license"]]
    assets.append(
        {
            "key": key,
            "kind": "exercise",
            "match": match,
            "images": local,
            "title": Path(item["image"]).stem,
            "author": item["license_author"],
            "license": lic["short_name"],
            "licenseUrl": lic["url"],
            "source": "https://wger.de/en/exercise/" + str(item["exercise"]) + "/view/",
            "originalUrl": item["image"],
            "note": (
                "Original two-position exercise illus"
                "tration by Everkinetic, via wger. No"
                " image modifications."
            ),
        }
    )
    print(key, lic["short_name"], flush=True)
# Related exercise references; use the first suitable public dataset images.
for key, folder, match, note in [
    (
        "goblet-squat",
        "Goblet_Squat",
        ["哑铃高脚杯深蹲"],
        (
            "Related goblet-squat movement refere"
            "nce, shown with a kettlebell variant"
            ". Original photographs retained."
        ),
    ),
    (
        "dumbbell-deadlift",
        "Stiff-Legged_Dumbbell_Deadlift",
        ["罗马尼亚硬拉"],
        (
            "Related dumbbell hip-hinge/deadlift "
            "reference from the stiff-legged vari"
            "ant. Original photographs retained."
        ),
    ),
]:
    base = (
        "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/"
        + folder
    )
    local = []
    for n in range(2):
        filename = f"{key}-{n + 1}.jpg"
        (DEST / filename).write_bytes(get(base + f"/{n}.jpg").read())
        local.append("/library-media/" + filename)
    assets.append(
        {
            "key": key,
            "kind": "exercise",
            "match": match,
            "images": local,
            "title": folder.replace("_", " "),
            "author": (
                "free-exercise-db contributors; indiv"
                "idual photographer not supplied by s"
                "ource"
            ),
            "license": "Unlicense",
            "licenseUrl": "https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE",
            "source": "https://github.com/yuhonas/free-exercise-db/tree/main/exercises/"
            + folder,
            "originalUrl": base + "/0.jpg",
            "note": note,
        }
    )
    print(key, "Unlicense", flush=True)
(DEST / "free-exercise-db-LICENSE.txt").write_bytes(
    get(
        "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/LICENSE"
    ).read()
)
(DEST / "credits.json").write_text(
    json.dumps(assets, ensure_ascii=False, indent=2), encoding="utf8"
)
(ROOT / "frontend/src/library/media.json").write_text(
    json.dumps(assets, ensure_ascii=False, indent=2), encoding="utf8"
)
