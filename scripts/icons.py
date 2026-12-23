# Делает маленькие иконки site/ic/<id>.webp из больших PNG, чтобы страница грузилась быстрее.
# Запуск: python3 scripts/icons.py <папка с базой EXBO>/global <папка sc-db>/merged/icons/custom
import json, sys
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
base, custom = Path(sys.argv[1]), Path(sys.argv[2])
out = root / "site/ic"
out.mkdir(exist_ok=True)
paths = {c[0].split("/")[-1]: base / "icons" / (c[0] + ".png") for c in json.loads((root / "site/catalog.json").read_text())}
paths |= {i["id"]: base / i["i"].lstrip("/") for i in json.loads((root / "site/prices.json").read_text())["items"] if i["id"] not in paths}
paths |= {p.stem: p for p in custom.glob("*.png") if p.stem not in paths or not paths[p.stem].exists()}
n = 0
for id, p in paths.items():
    if not p.exists():
        continue
    im = Image.open(p).convert("RGBA")
    im.thumbnail((112, 112), Image.LANCZOS)
    im.save(out / f"{id}.webp", quality=78, method=6, alpha_quality=80)
    n += 1
print("Иконок:", n)
