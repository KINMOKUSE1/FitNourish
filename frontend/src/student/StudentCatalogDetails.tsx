import { useState } from "react";
import { Link } from "react-router";
import {
  ArrowUpRight,
  ChevronRight,
  Dumbbell,
  Flame,
  Utensils,
} from "lucide-react";
import { Root as Label } from "@radix-ui/react-label";
import { Button } from "../../preview/ui/button";
import { Input } from "../../preview/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import { assetFor } from "../library/LibraryBrowse";
import { kinds, states, type Item } from "../library/types";
import { metricNumber as n } from "./body-display";
export function StudentCatalogDetails({
  item,
  close,
}: {
  item: Item;
  close: () => void;
}) {
  const [grams, setGrams] = useState("100");
  const asset = assetFor(item.name),
    exercise = "measureKind" in item;
  const amount = Number(grams),
    valid =
      grams.trim() !== "" &&
      Number.isFinite(amount) &&
      amount > 0 &&
      amount <= 5000;
  const Icon = exercise ? Dumbbell : Utensils;
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetContent
        side="bottom"
        className="student-sheet max-h-[94dvh] gap-0 rounded-t-3xl"
      >
        <SheetHeader>
          <SheetTitle>{item.name}</SheetTitle>
          <SheetDescription>
            {exercise
              ? `${item.bodyPart} · ${item.equipment}`
              : `${item.category} · ${states[item.state]} · 每100克营养`}
          </SheetDescription>
        </SheetHeader>
        <div className="student-catalog-detail-body">
          <div
            className={`student-catalog-illustrations ${exercise ? "exercise" : "food"}`}
          >
            {asset ? (
              asset.images.map((src, index) => (
                <img
                  key={src}
                  src={src}
                  alt={
                    item.name +
                    (asset.images.length > 1 ? ` · 位置${index + 1}` : "")
                  }
                />
              ))
            ) : (
              <Icon size={44} strokeWidth={1.3} />
            )}
          </div>
          {exercise ? (
            <>
              <span className="student-catalog-tag">
                {kinds[item.measureKind]}
              </span>
              <h2>动作要领</h2>
              <p className="student-catalog-instructions">
                {item.instructions || "暂未提供动作说明"}
              </p>
              <Button
                variant="outline"
                className="student-catalog-history-link w-full"
                asChild
              >
                <Link to={`/student/workouts?exerciseId=${item.id}`}>
                  查看我的动作记录
                  <ChevronRight size={16} />
                </Link>
              </Button>
            </>
          ) : (
            <>
              <div className="student-food-portion">
                <Label htmlFor="catalog-grams">试算份量</Label>
                <div>
                  <Input
                    id="catalog-grams"
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    max="5000"
                    step="0.01"
                    value={grams}
                    className="h-11 text-base md:text-base"
                    onChange={(e) => setGrams(e.target.value)}
                  />
                  <span>克</span>
                </div>
              </div>
              {!valid && (
                <p className="student-catalog-portion-hint" role="status">
                  输入大于0、至多5000克的份量
                </p>
              )}
              <div className="student-catalog-energy">
                <Flame size={23} />
                <strong>
                  {valid ? n((item.energyKcal * amount) / 100) : "—"}
                </strong>
                <span>kcal</span>
                <small>{valid ? `${n(amount)}克能量` : "待填写份量"}</small>
              </div>
              <div className="student-catalog-macros">
                {[
                  ["蛋白质", item.proteinG],
                  ["碳水", item.carbohydrateG],
                  ["脂肪", item.fatG],
                ].map(([label, value]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <strong>
                      {valid ? n((Number(value) * amount) / 100) : "—"}
                      <small>g</small>
                    </strong>
                  </div>
                ))}
              </div>
              <p className="student-catalog-portion-hint">
                份量试算 · 尚未记入饮食日志
              </p>
              <div className="student-food-source">
                <span>营养来源</span>
                <p>{item.source}</p>
              </div>
            </>
          )}
          {asset && (
            <div className="student-catalog-credit">
              <a href={asset.source} target="_blank" rel="noreferrer">
                图片：{asset.author}
                <ArrowUpRight size={12} />
              </a>
              <a href={asset.licenseUrl} target="_blank" rel="noreferrer">
                {asset.license}
              </a>
            </div>
          )}
        </div>
        {!exercise && (
          <div className="student-sheet-action">
            <Button className="student-primary w-full" asChild>
              <Link to="/student/nutrition">
                去饮食日志记录
                <ChevronRight size={17} />
              </Link>
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
