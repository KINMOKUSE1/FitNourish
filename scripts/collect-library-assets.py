"""Fetch original openly licensed library references and retain attribution."""
import json,urllib.request,urllib.parse,re,html
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
DEST=ROOT/"frontend/public/library-media"
DEST.mkdir(parents=True,exist_ok=True)
headers={"User-Agent":"FitNourishLocalDesign/1.0 (local reference assets)"}
def get(url):return urllib.request.urlopen(urllib.request.Request(url,headers=headers),timeout=60)
assets=[]
foods=[
 ("oats","File:Elovena oatmeal porridge.jpg",["燕麦粥"]),
 ("rice","File:Bowl of Cooked Brown Rice.jpg",["糙米饭"]),
 ("broccoli","File:Liat Portal for Foodie Disorder - Steamed Broccoli.jpg",["西兰花"]),
 ("chicken","File:Grilled Chicken Breast with Sauteed Vegetables.jpg",["鸡胸肉"]),
 ("plain-yogurt","File:Plain Yogurt.jpg",["原味酸奶"]),
 ("cooked-salmon","File:Cooked salmon steak.jpeg",["三文鱼"]),
]
for key,title,match in foods:
 q=urllib.parse.urlencode({"action":"query","titles":title,"prop":"imageinfo","iiprop":"url|extmetadata","format":"json"})
 d=json.load(get("https://commons.wikimedia.org/w/api.php?"+q))
 page=next(iter(d["query"]["pages"].values()));im=page["imageinfo"][0];meta=im["extmetadata"]
 url=im["url"].split("?")[0];suffix=Path(urllib.parse.urlparse(url).path).suffix
 original=get(url).read();filename=key+suffix
 (DEST/filename).write_bytes(original)
 strip=lambda value:html.unescape(re.sub("<[^>]*>","",value or ""))
 assets.append({"key":key,"kind":"food","match":match,"images":["/library-media/"+filename],"title":title[5:],"author":strip(meta.get("Artist",{}).get("value")),"license":meta.get("LicenseShortName",{}).get("value"),"licenseUrl":meta.get("LicenseUrl",{}).get("value"),"source":im["descriptionurl"],"originalUrl":url,"note":"Original image retained; displayed with CSS object-fit. A reference photo, not a portion measurement."})
 print(key,len(original),assets[-1]["license"],flush=True)
images=json.load(get("https://wger.de/api/v2/exerciseimage/?limit=500"))["results"]
licenses={l["id"]:l for l in json.load(get("https://wger.de/api/v2/license/"))["results"]}
for key,ids,match in [
 ("dumbbell-bench",[113,114],["哑铃卧推"]),
 ("dumbbell-press",[173,174],["哑铃肩推"]),
 ("seated-row",[144,143],["坐姿划船"]),
 ("biceps-curl",[19,20],["站姿弯举","杠铃弯举"]),
]:
 chosen=[next(x for x in images if x["id"]==i) for i in ids]
 local=[]
 for n,item in enumerate(chosen):
  suffix=Path(urllib.parse.urlparse(item["image"]).path).suffix
  filename=f"{key}-{n+1}{suffix}"
  (DEST/filename).write_bytes(get(item["image"]).read());local.append("/library-media/"+filename)
 item=chosen[0];lic=licenses[item["license"]]
 assets.append({"key":key,"kind":"exercise","match":match,"images":local,"title":Path(item["image"]).stem,"author":item["license_author"],"license":lic["short_name"],"licenseUrl":lic["url"],"source":"https://wger.de/en/exercise/"+str(item["exercise"])+"/view/","originalUrl":item["image"],"note":"Original two-position exercise illustration by Everkinetic, via wger. No image modifications."})
 print(key,lic["short_name"],flush=True)
(DEST/"credits.json").write_text(json.dumps(assets,ensure_ascii=False,indent=2),encoding="utf8")
(ROOT/"frontend/src/library/media.json").write_text(json.dumps(assets,ensure_ascii=False,indent=2),encoding="utf8")
