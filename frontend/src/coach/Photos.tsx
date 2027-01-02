import { useState } from "react";
import { Camera, Expand, ImageIcon } from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Card } from "../../preview/ui/card";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../preview/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
import { PrivateImage } from "../photos/PrivateImage";
import { PhotoTimeline } from "./photos/PhotoTimeline";
import type { components } from "../api.generated";
import { ErrorNotice } from "../requests";
type Photo = components["schemas"]["PhotoView"];
const angles: Record<Photo["angle"], string> = {
  front: "正面",
  side: "侧面",
  back: "背面",
};
export function CoachPhotos({
  photos,
  loading,
  error,
  more,
  onMore,
}: {
  photos: Photo[];
  loading: boolean;
  error: unknown;
  more: boolean;
  onMore: () => void;
}) {
  const [chosenAngle, setAngle] = useState<Photo["angle"]>("front");
  const [earlier, setEarlier] = useState(""),
    [later, setLater] = useState(""),
    [originalId, setOriginal] = useState<string>();
  const availableAngles = (Object.keys(angles) as Photo["angle"][]).filter(
    (angle) => photos.some((photo) => photo.angle === angle),
  );
  const angle = availableAngles.includes(chosenAngle)
    ? chosenAngle
    : availableAngles[0] || chosenAngle;
  const currentPhotos = photos.filter((photo) => photo.angle === angle);
  const dates = Array.from(
    new Set(currentPhotos.map((photo) => photo.takenOn)),
  ).sort();
  const last = dates.includes(later) ? later : dates.at(-1) || "";
  const earlierDates = dates.filter((day) => day < last);
  const first = earlierDates.includes(earlier) ? earlier : earlierDates.at(-1);
  const laterDates = dates.filter((day) => !first || day > first);
  const original = photos.find((photo) => photo.id === originalId);
  const frames = [
    ...(first
      ? [
          {
            day: first,
            label: "对比基准",
            dates: earlierDates,
            change: setEarlier,
          },
        ]
      : []),
    ...(last
      ? [
          {
            day: last,
            label: first ? "较近记录" : "当前记录",
            dates: laterDates,
            change: setLater,
          },
        ]
      : []),
  ];
  const selectTimeline = (day: string) => {
    setLater(day);
    // Choosing an older endpoint also selects its nearest earlier comparison.
    if (!first || day <= first) setEarlier("");
  };
  return (
    <section className="photo-comparison-page">
      <header className="photo-comparison-heading">
        <h1>进度照片</h1>
        <Select
          value={angle}
          onValueChange={(value) => {
            setAngle(value as Photo["angle"]);
            setEarlier("");
            setLater("");
            setOriginal(undefined);
          }}
        >
          <SelectTrigger size="sm" className="w-32" aria-label="照片角度">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(angles) as Photo["angle"][]).map((value) => (
              <SelectItem
                key={value}
                value={value}
                disabled={!availableAngles.includes(value)}
              >
                {angles[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </header>
      <ErrorNotice error={error} />
      {loading && (
        <span className="photo-comparison-status" role="status">
          正在读取照片…
        </span>
      )}
      {!error && frames.length > 0 && (
        <div
          className={
            "photo-comparison-grid" +
            (frames.length === 1 ? " photo-single-record" : "")
          }
        >
          {frames.map((frame) => {
            const photo = currentPhotos.find(
              (photo) => photo.takenOn === frame.day,
            );
            return (
              <Card
                className="photo-comparison-frame gap-0 py-0 shadow-none"
                key={frame.label}
              >
                <header>
                  <span>{frame.label}</span>
                  {frame.dates.length > 1 ? (
                    <Select value={frame.day} onValueChange={frame.change}>
                      <SelectTrigger
                        size="sm"
                        aria-label={frame.label + "日期"}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[...frame.dates].reverse().map((day) => (
                          <SelectItem value={day} key={day}>
                            {day}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <time dateTime={frame.day}>{frame.day}</time>
                  )}
                </header>
                <div className="photo-comparison-image" aria-busy={loading}>
                  <button
                    type="button"
                    className="photo-comparison-open"
                    disabled={loading || !photo}
                    onClick={() => photo && setOriginal(photo.id)}
                    aria-label={"查看" + frame.day + angles[angle] + "原图"}
                  >
                    <span className="sr-only">查看原图</span>
                  </button>

                  {photo && !loading ? (
                    <PrivateImage
                      id={photo.id}
                      variant="thumbnail"
                      alt={frame.day + " " + angles[angle]}
                    />
                  ) : (
                    <span className="photo-comparison-placeholder">
                      <ImageIcon size={24} aria-hidden="true" />
                      <span>读取中</span>
                    </span>
                  )}
                  {!loading && photo && (
                    <span className="photo-comparison-expand">
                      <Expand size={13} aria-hidden="true" />
                      原图
                    </span>
                  )}
                </div>
                <footer>
                  <time dateTime={frame.day}>{frame.day}</time>
                  <span>{angles[angle]}</span>
                </footer>
              </Card>
            );
          })}
        </div>
      )}
      {!error && !loading && !frames.length && (
        <Card className="photo-comparison-empty flex-row flex-wrap gap-3 px-4 py-8 shadow-none">
          <Camera size={28} aria-hidden="true" />
          <span>暂无已分享的照片</span>
          {more && (
            <Button variant="outline" size="sm" onClick={onMore}>
              读取更早记录
            </Button>
          )}
        </Card>
      )}
      {!error && (
        <PhotoTimeline
          photos={photos}
          angle={angle}
          selectedDay={last}
          loading={loading}
          onSelect={selectTimeline}
          more={more}
          onMore={onMore}
        />
      )}
      <Dialog
        open={!!original && !error}
        onOpenChange={(open) => {
          if (!open) setOriginal(undefined);
        }}
      >
        <DialogContent className="desk photo-comparison-original sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {original?.takenOn} · {original ? angles[original.angle] : ""}
            </DialogTitle>
            <DialogDescription className="sr-only">
              查看已分享照片的原图
            </DialogDescription>
          </DialogHeader>
          {original && !loading && !error ? (
            <PrivateImage
              id={original.id}
              variant="original"
              alt={original.takenOn + " " + angles[original.angle] + "原图"}
            />
          ) : (
            <span role="status" className="photo-comparison-status">
              正在读取照片…
            </span>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
