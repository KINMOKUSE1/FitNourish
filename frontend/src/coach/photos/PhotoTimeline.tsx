import { useMemo } from "react";
import { ChevronLeft } from "lucide-react";
import { Button } from "../../../preview/ui/button";
import type { components } from "../../api.generated";
import { PrivateImage } from "../../photos/PrivateImage";

type Photo = components["schemas"]["PhotoView"];
type Props = {
  photos: Photo[];
  angle: Photo["angle"];
  selectedDay: string;
  loading: boolean;
  onSelect: (day: string) => void;
  more: boolean;
  onMore: () => void;
};
const angles: Record<Photo["angle"], string> = {
  front: "正面",
  side: "侧面",
  back: "背面",
};

export function PhotoTimeline({
  photos,
  angle,
  selectedDay,
  loading,
  onSelect,
  more,
  onMore,
}: Props) {
  const items = useMemo(() => {
    const byDay = new Map<string, Photo>();
    const sorted = photos
      .filter((photo) => photo.angle === angle)
      .sort(
        (a, b) =>
          b.takenOn.localeCompare(a.takenOn) ||
          b.createdAt.localeCompare(a.createdAt),
      );
    for (const photo of sorted)
      if (!byDay.has(photo.takenOn)) byDay.set(photo.takenOn, photo);
    return [...byDay.values()];
  }, [photos, angle]);
  if (!loading && !items.length && !more) return null;
  return (
    <section
      className="photo-timeline"
      aria-label={angles[angle] + "照片拍摄记录"}
    >
      <header className="photo-timeline-heading">
        <h2>拍摄记录</h2>
        {more && (
          <Button variant="ghost" size="sm" disabled={loading} onClick={onMore}>
            <ChevronLeft size={13} aria-hidden="true" />
            更早照片
          </Button>
        )}
      </header>
      {loading ? (
        <p role="status" className="photo-timeline-status">
          正在载入照片…
        </p>
      ) : items.length > 0 ? (
        <div
          className="photo-timeline-strip overflow-x-auto"
          aria-label="选择比较日期"
        >
          {items.map((photo) => (
            <button
              type="button"
              key={photo.id}
              className="photo-timeline-item"
              aria-pressed={photo.takenOn === selectedDay}
              aria-label={
                "比较 " + photo.takenOn + " " + angles[angle] + "照片"
              }
              onClick={() => onSelect(photo.takenOn)}
            >
              <span className="photo-timeline-image">
                <PrivateImage
                  id={photo.id}
                  variant="thumbnail"
                  alt={photo.takenOn + " " + angles[angle]}
                />
              </span>
              <time dateTime={photo.takenOn}>{photo.takenOn}</time>
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
