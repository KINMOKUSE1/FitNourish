import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { ArrowLeft, Camera, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { Button } from "../../preview/ui/button";
import { Checkbox } from "../../preview/ui/checkbox";
import { Skeleton } from "../../preview/ui/skeleton";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../preview/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "../../preview/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../preview/ui/dialog";
import type { Identity } from "../api";
import {
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
  useRequestKey,
} from "../requests";
import { photosQuery } from "../photos/queries";
import { PrivateImage } from "../photos/PrivateImage";
import {
  deletePhoto,
  sharePhoto,
  photoAngles,
  type Photo,
} from "../photos/mutations";
import { StudentPhotoUpload } from "./StudentPhotoUpload";
export function StudentPhotos() {
  const me = useLoaderData<Identity>(),
    cache = useQueryClient(),
    [params] = useSearchParams();
  const days = params.get("days") === "30" ? 30 : 7,
    options = photosQuery(me.id, me.id);
  const query = useInfiniteQuery({
    ...options,
    refetchOnMount: false,
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
  });
  useRefreshOnFocus(query.refetch);
  const [visible, setVisible] = useState(document.visibilityState !== "hidden");
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const [angle, setAngle] = useState<Photo["angle"]>("front"),
    [left, setLeft] = useState(""),
    [right, setRight] = useState(""),
    [selected, setSelected] = useState<string>(),
    [upload, setUpload] = useState(false),
    [removing, setRemoving] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(),
    [notice, setNotice] = useState("");
  const lock = useRef(false),
    key = useRequestKey(),
    denied = isAccessFailure(query.error ?? error);
  const items = !denied
    ? [
        ...new Map(
          (query.data?.pages.flatMap((p) => p.items) ?? []).map((p) => [
            p.id,
            p,
          ]),
        ).values(),
      ].sort((a, b) => b.takenOn.localeCompare(a.takenOn))
    : [];
  const filtered = items.filter((p) => p.angle === angle),
    dates = [...new Set(filtered.map((p) => p.takenOn))].sort();
  const first = dates.includes(left) ? left : dates[0],
    second = dates.includes(right) ? right : dates.at(-1),
    relation = query.data?.pages[0].currentRelationshipId;
  const photo = items.find((p) => p.id === selected),
    renderImages = visible && !denied;
  const setCached = (result: Photo | { id: string; deleted: true }) =>
    cache.setQueryData<typeof query.data>(options.queryKey, (current) =>
      current
        ? {
            ...current,
            pages: current.pages.map((page, index) => ({
              ...page,
              items:
                "deleted" in result
                  ? page.items.filter((p) => p.id !== result.id)
                  : index === 0
                    ? [result, ...page.items.filter((p) => p.id !== result.id)]
                    : page.items.filter((p) => p.id !== result.id),
            })),
          }
        : current,
    );
  const setShared = async (shared: boolean) => {
    if (!photo || !relation || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const result = await sharePhoto(
        photo.id,
        relation,
        shared,
        key.keyFor({ photoId: photo.id, relationshipId: relation, shared }),
      );
      setCached(result ?? { ...photo, sharedWithCurrentCoach: false });
      key.resetKey();
      setNotice(
        shared ? "当前教练现在可以查看这张照片" : "已撤回这张照片的教练授权",
      );
      void cache.invalidateQueries({ queryKey: options.queryKey });
    } catch (reason) {
      setError(reason);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <div className="student-photos-page">
      <div className="student-subpage-heading">
        <Button variant="ghost" size="icon" asChild>
          <Link to={`/student/progress?days=${days}`} aria-label="返回进度">
            <ArrowLeft size={21} />
          </Link>
        </Button>
        <h1>进度照片</h1>
        <Button
          size="sm"
          disabled={!query.data || !!query.error || denied}
          onClick={() => setUpload(true)}
        >
          <Plus size={17} />
          记录
        </Button>
      </div>
      {notice && (
        <p className="student-saved-notice" role="status">
          {notice}
        </p>
      )}
      <ErrorNotice error={query.error ?? error} />
      {(query.error || isAccessFailure(error)) && (
        <Button
          variant="outline"
          onClick={() => {
            setError(undefined);
            void query.refetch();
          }}
        >
          重新加载照片
        </Button>
      )}
      {query.isPending && <Skeleton className="h-72 w-full rounded-2xl" />}
      <div
        className="student-angle-buttons"
        role="group"
        aria-label="查看照片角度"
      >
        {Object.entries(photoAngles).map(([id, label]) => (
          <Button
            key={id}
            variant="ghost"
            aria-pressed={angle === id}
            onClick={() => {
              setAngle(id as Photo["angle"]);
              setLeft("");
              setRight("");
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {query.data && !denied && (
        <>
          <section className="student-photo-comparison">
            <div className="student-section-line">
              <h2>看看这一段的变化</h2>
              <span className="student-muted-caption">
                {photoAngles[angle]}对比
              </span>
            </div>
            {dates.length > 1 ? (
              <div className="student-photo-pair">
                {(
                  [
                    { day: first, change: setLeft, label: "较早日期" },
                    { day: second, change: setRight, label: "较晚日期" },
                  ] as const
                ).map(({ day, change, label }) => {
                  const image = filtered.find((p) => p.takenOn === day);
                  return (
                    <div key={label}>
                      <Select value={day} onValueChange={change}>
                        <SelectTrigger
                          className="h-10 w-full bg-white text-xs"
                          aria-label={label}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {dates.map((date) => (
                            <SelectItem value={date} key={date}>
                              {date}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <button
                        type="button"
                        className="student-photo-frame"
                        disabled={!image}
                        aria-label={`查看${day}${photoAngles[angle]}原图`}
                        onClick={() => image && setSelected(image.id)}
                      >
                        {image && renderImages ? (
                          <PrivateImage
                            id={image.id}
                            variant="thumbnail"
                            alt={`${day}${photoAngles[angle]}照片`}
                          />
                        ) : (
                          <Camera size={27} />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="student-photo-empty">
                <Camera size={32} />
                <h3>
                  {dates.length
                    ? "再记录一次，就能对比变化"
                    : "留下这一阶段的样子"}
                </h3>
                <p>
                  {dates.length
                    ? "从下面查看已有照片，也可以换一个角度"
                    : "不必一次拍齐，先记录一张也很好"}
                </p>
                <Button variant="outline" onClick={() => setUpload(true)}>
                  记录照片
                  <Plus size={16} />
                </Button>
              </div>
            )}
          </section>
          <div className="student-section-line">
            <h2>照片记录</h2>
            <span className="student-muted-caption">
              {photoAngles[angle]} {filtered.length} 张
            </span>
          </div>
          <div className="student-photo-grid">
            {filtered.map((image) => (
              <button
                type="button"
                key={image.id}
                onClick={() => setSelected(image.id)}
              >
                <div className="student-photo-frame">
                  {renderImages ? (
                    <PrivateImage
                      id={image.id}
                      variant="thumbnail"
                      alt={`${image.takenOn}${photoAngles[image.angle]}照片`}
                    />
                  ) : (
                    <Camera size={25} />
                  )}
                </div>
                <div>
                  <strong>{image.takenOn}</strong>
                  {image.sharedWithCurrentCoach ? (
                    <Eye size={13} />
                  ) : (
                    <EyeOff size={13} />
                  )}
                </div>
                <small>
                  {image.sharedWithCurrentCoach ? "当前教练可见" : "仅自己可见"}
                </small>
              </button>
            ))}
          </div>
          {!filtered.length && items.length > 0 && (
            <p className="student-card-footnote">
              已加载的照片中还没有{photoAngles[angle]}照片
            </p>
          )}
          {query.hasNextPage && (
            <Button
              variant="ghost"
              className="w-full"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {query.isFetchingNextPage ? "加载中…" : "加载更早的照片"}
            </Button>
          )}
          {query.hasNextPage && (
            <p className="student-card-footnote">日期对比使用当前已加载照片</p>
          )}
        </>
      )}
      <Sheet
        open={!!photo}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setSelected(undefined);
            setRemoving(false);
          }
        }}
      >
        <SheetContent
          side="bottom"
          className="student-sheet student-photo-detail max-h-[94dvh] gap-0 rounded-t-3xl"
        >
          <SheetHeader>
            <SheetTitle>
              {photo?.takenOn} · {photo ? photoAngles[photo.angle] : ""}
            </SheetTitle>
            <SheetDescription>
              {photo?.sharedWithCurrentCoach ? "当前教练可见" : "仅自己可见"}
            </SheetDescription>
          </SheetHeader>
          {photo && (
            <>
              <div className="student-photo-detail-body">
                <div className="student-photo-original">
                  {renderImages && (
                    <PrivateImage
                      id={photo.id}
                      variant="original"
                      alt={`${photo.takenOn}${photoAngles[photo.angle]}原图`}
                    />
                  )}
                </div>
                <ErrorNotice error={error} />
                {relation ? (
                  <div className="student-photo-sharing">
                    <div>
                      <strong>允许当前教练查看</strong>
                      <p>只调整这一张照片</p>
                    </div>
                    <Checkbox
                      id="student-photo-sharing"
                      className="size-6"
                      aria-label="允许当前教练查看这张照片"
                      checked={photo.sharedWithCurrentCoach}
                      disabled={busy}
                      onCheckedChange={(v) => void setShared(v === true)}
                    />
                  </div>
                ) : (
                  <p className="student-card-footnote">
                    当前没有指导教练，照片仅自己可见
                  </p>
                )}
              </div>
              <div className="student-sheet-action">
                <Button
                  variant="ghost"
                  className="w-full text-destructive"
                  disabled={busy}
                  onClick={() => setRemoving(true)}
                >
                  <Trash2 size={17} />
                  删除这张照片
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      <Dialog
        open={removing && !!photo}
        onOpenChange={(open) => {
          if (!busy) setRemoving(open);
        }}
      >
        <DialogContent className="student-dialog max-w-[calc(100%_-_32px)] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>删除这张照片？</DialogTitle>
            <DialogDescription>
              {photo?.takenOn}的{photo ? photoAngles[photo.angle] : ""}
              照片删除后无法恢复。
            </DialogDescription>
          </DialogHeader>
          <ErrorNotice error={error} />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setRemoving(false)}
            >
              保留照片
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={async () => {
                if (!photo || lock.current) return;
                lock.current = true;
                setBusy(true);
                setError(undefined);
                try {
                  await deletePhoto(photo.id);
                  setCached({ id: photo.id, deleted: true });
                  setRemoving(false);
                  setSelected(undefined);
                  setNotice("照片已删除");
                  void cache.invalidateQueries({ queryKey: options.queryKey });
                } catch (reason) {
                  setError(reason);
                } finally {
                  lock.current = false;
                  setBusy(false);
                }
              }}
            >
              {busy ? "正在删除…" : "删除照片"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {upload && (
        <StudentPhotoUpload
          studentId={me.id}
          hasCoach={!!relation}
          close={() => setUpload(false)}
          saved={(result) => {
            setCached(result);
            setUpload(false);
            setSelected(result.id);
            setNotice(
              `照片已保存 · ${result.sharedWithCurrentCoach ? "当前教练可见" : "仅自己可见"}`,
            );
            void cache.invalidateQueries({ queryKey: options.queryKey });
          }}
        />
      )}
    </div>
  );
}
