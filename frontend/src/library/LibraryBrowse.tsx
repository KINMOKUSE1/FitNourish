import { useState } from "react";
import { Search, Dumbbell, Utensils, ArrowUpRight } from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import { Badge } from "../../preview/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../preview/ui/select";
import type { Item, Kind } from "./types";
import media from "./media.json";
export type LibraryAsset = {
  key: string;
  kind: string;
  match: string[];
  images: string[];
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
  note: string;
};
export function assetFor(name: string): LibraryAsset | undefined {
  return (media as LibraryAsset[]).find((a) =>
    a.match.some(
      (m) =>
        name === m || name.startsWith(m + "-") || name.startsWith(m + "（"),
    ),
  );
}
export function LibraryBrowse({
  kind,
  items,
  pending,
  more,
  onMore,
  onSearch,
}: {
  kind: Kind;
  items: Item[];
  pending: boolean;
  more: boolean;
  onMore: () => void;
  onSearch: (filters: {
    search: string;
    first: string;
    second: string;
  }) => void;
}) {
  const [selected, select] = useState<Item>(),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState("all");
  const asset = selected ? assetFor(selected.name) : undefined;
  const categories = Array.from(
    new Set(items.map((i) => ("measureKind" in i ? i.bodyPart : i.category))),
  ).filter(Boolean);
  const Icon = kind === "exercises" ? Dumbbell : Utensils;
  return (
    <section className="visual-library">
      <header className="library-browse-heading">
        <div className="library-browse-title">
          <Icon size={20} aria-hidden="true" />
          <h1>{kind === "exercises" ? "动作库" : "食物库"}</h1>
        </div>
        <form
          className="library-browse-filters"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            onSearch({
              search,
              first: category === "all" ? "" : category,
              second: "",
            });
          }}
        >
          <div className="relative">
            <Search
              size={15}
              aria-hidden="true"
              className="absolute left-3 top-2 text-muted-foreground"
            />
            <Input
              className="pl-9 w-64 bg-white"
              style={{ height: 32 }}
              aria-label="名称搜索"
              placeholder={kind === "exercises" ? "搜索动作…" : "搜索食物…"}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            value={category}
            onValueChange={(v) => {
              setCategory(v);
              onSearch({ search, first: v === "all" ? "" : v, second: "" });
            }}
          >
            <SelectTrigger
              className="w-36 bg-white"
              style={{ height: 32 }}
              aria-label="分类"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {kind === "exercises" ? "所有部位" : "所有分类"}
              </SelectItem>
              {categories.map((v) => (
                <SelectItem key={v} value={v}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" type="submit">
            搜索
          </Button>
        </form>
      </header>
      {pending && <p role="status">正在载入…</p>}
      <div className="visual-library-grid">
        {items.map((item) => {
          const img = assetFor(item.name);
          return (
            <button
              type="button"
              className={"library-tile " + kind}
              key={item.id}
              onClick={() => select(item)}
            >
              <div className="library-tile-image">
                {img ? (
                  <img src={img.images[0]} alt={item.name} loading="lazy" />
                ) : (
                  <Icon size={32} aria-hidden="true" strokeWidth={1} />
                )}
                <span className="library-tile-open">
                  <ArrowUpRight size={15} aria-hidden="true" />
                </span>
              </div>
              <div className="library-tile-info">
                <h2>{item.name}</h2>
                {"measureKind" in item ? (
                  <p>
                    {item.bodyPart} · {item.equipment}
                  </p>
                ) : (
                  <div className="food-tile-nutrients">
                    <strong>
                      {item.energyKcal}
                      <small>kcal</small>
                    </strong>
                    <span>每 100 g</span>
                    <span>蛋白质 {item.proteinG} g</span>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
      {!pending && !items.length && (
        <div className="record-empty">
          <Search size={28} aria-hidden="true" />
          <span>没有匹配的条目</span>
        </div>
      )}
      {more && (
        <Button variant="outline" onClick={onMore}>
          更多条目
        </Button>
      )}
      <Sheet
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) select(undefined);
        }}
      >
        <SheetContent className="desk library-item-sheet sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{selected?.name}</SheetTitle>
            <SheetDescription className="sr-only">条目详情</SheetDescription>
          </SheetHeader>
          {selected && (
            <div className="px-6 pb-6">
              {asset && (
                <>
                  <div
                    className={
                      "library-detail-images " +
                      (asset.kind === "exercise" ? "exercise-pair" : "")
                    }
                  >
                    {asset.images.map((src, i) => (
                      <img
                        src={src}
                        alt={
                          selected.name +
                          (asset.images.length > 1
                            ? " · 动作位置 " + (i + 1)
                            : "")
                        }
                        key={src}
                      />
                    ))}
                  </div>
                  <div className="asset-credit">
                    <a href={asset.source} target="_blank" rel="noreferrer">
                      {asset.author}
                    </a>
                    <a href={asset.licenseUrl} target="_blank" rel="noreferrer">
                      {asset.license}
                    </a>
                  </div>
                </>
              )}
              {"measureKind" in selected ? (
                <>
                  <div className="flex gap-2 my-5">
                    <Badge variant="outline">{selected.bodyPart}</Badge>
                    <Badge variant="outline">{selected.equipment}</Badge>
                  </div>
                  <h3 className="text-sm font-medium mb-3">动作说明</h3>
                  <p className="text-sm leading-7 text-muted-foreground">
                    {selected.instructions}
                  </p>
                </>
              ) : (
                <>
                  <div className="food-detail-nutrients">
                    {[
                      ["能量", selected.energyKcal, "kcal"],
                      ["蛋白质", selected.proteinG, "g"],
                      ["脂肪", selected.fatG, "g"],
                      ["碳水", selected.carbohydrateG, "g"],
                    ].map(([label, value, unit]) => (
                      <div key={label}>
                        <span>{label}</span>
                        <strong>
                          {value}
                          <small>{unit}</small>
                        </strong>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-5">
                    每 100 g ·{" "}
                    {selected.state === "cooked"
                      ? "熟"
                      : selected.state === "raw"
                        ? "生"
                        : "即食"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-3">
                    营养来源 · {selected.source}
                  </p>
                </>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}
