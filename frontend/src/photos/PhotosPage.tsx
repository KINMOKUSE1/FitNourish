import { useEffect, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLoaderData, useParams, useSearchParams } from "react-router";
import { api, type ApiError, type Identity } from "../api";
import type { components } from "../api.generated";
import {
  ApiFailure,
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
  useRequestKey,
} from "../requests";
import { Button, Input } from "../ui";
import { addDays, businessToday } from "../plans/types";
import { photosQuery } from "./queries";
import { PrivateImage } from "./PrivateImage";
type Photo = components["schemas"]["PhotoView"];
type Angle = Photo["angle"];
const angles: Record<Angle, string> = {
  front: "正面",
  side: "侧面",
  back: "背面",
};

export function PhotosPage() {
  const me = useLoaderData<Identity>();
  const { studentId = me.id } = useParams();
  const [params] = useSearchParams();
  return (
    <PhotosContent
      key={`${me.id}:${studentId}:${params.get("relationshipId")}`}
      studentId={studentId}
      relationshipId={params.get("relationshipId") ?? undefined}
    />
  );
}
function PhotosContent({
  studentId,
  relationshipId,
}: {
  studentId: string;
  relationshipId?: string;
}) {
  const me = useLoaderData<Identity>();
  const cache = useQueryClient();
  const editable = me.role === "student" && me.id === studentId;
  const options = photosQuery(me.id, studentId, relationshipId);
  const query = useInfiniteQuery({
    ...options,
    refetchOnMount: false,
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
  });
  useRefreshOnFocus(query.refetch);
  const [visible, setVisible] = useState(document.visibilityState !== "hidden");
  useEffect(() => {
    const changed = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", changed);
    return () => document.removeEventListener("visibilitychange", changed);
  }, []);
  const [angle, setAngle] = useState<Angle>("front");
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [original, setOriginal] = useState<string>();
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const requestKey = useRequestKey();
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const dates = [
    ...new Set(items.filter((p) => p.angle === angle).map((p) => p.takenOn)),
  ].sort();
  const first =
    left ||
    (dates.length > 1 ? dates[0] : addDays(dates[0] ?? businessToday(), -7));
  const second = right || dates.at(-1) || businessToday();
  const relation = query.data?.pages[0].currentRelationshipId;
  const refresh = () => cache.invalidateQueries({ queryKey: options.queryKey });
  const renderImages =
    visible && !isAccessFailure(query.error) && !query.isFetching;
  const mutate = async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await task();
      await refresh();
    } catch (reason) {
      setError(reason);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card home gallery">
      <h1>进度照片</h1>
      <p>
        <Link
          to={
            editable
              ? "/student"
              : `/coach/students/${studentId}/profile?relationshipId=${relationshipId ?? ""}`
          }
        >
          返回{editable ? "首页" : "学员档案"}
        </Link>
      </p>
      <nav className="local-index" aria-label="照片分区">
        {editable && <a href="#upload">上传照片</a>}
        <a href="#comparison">对比变化</a>
        <a href="#collection">{editable ? "管理照片" : "已分享照片"}</a>
      </nav>
      <p>
        {editable
          ? "可按拍摄日和角度对比。只有你和获准的当前教练能查看。"
          : "仅显示当前指导关系中学员授权的照片。"}
      </p>
      <ErrorNotice error={query.error ?? error} />
      <Button
        className="secondary"
        disabled={query.isFetching}
        onClick={() => void query.refetch()}
      >
        刷新照片
      </Button>
      {editable && <UploadPhoto studentId={studentId} saved={refresh} />}
      {!isAccessFailure(query.error) && query.data && (
        <>
          {items.length === 0 && <p>暂无可查看的进度照片。</p>}
          <h2 id="comparison">两日同角度对比</h2>
          <p>
            已载入 {dates.length} 个拍摄日的{angles[angle]}照片。
            {dates.length > 1 && (
              <Button
                type="button"
                className="quiet"
                onClick={() => {
                  setLeft("");
                  setRight("");
                  setOriginal(undefined);
                }}
              >
                比较最早与最近
              </Button>
            )}
          </p>
          <label htmlFor="compare-angle">比较角度</label>
          <select
            id="compare-angle"
            value={angle}
            onChange={(e) => {
              setAngle(e.target.value as Angle);
              setOriginal(undefined);
            }}
          >
            {Object.entries(angles).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <div className="photo-comparison">
            {(
              [
                { day: first, label: "较早日期", change: setLeft },
                { day: second, label: "较晚日期", change: setRight },
              ] as const
            ).map(({ day, label, change }) => {
              const photo = items.find(
                (p) => p.takenOn === day && p.angle === angle,
              );
              return (
                <section key={label}>
                  <Input
                    id={label}
                    label={label}
                    type="date"
                    max={businessToday()}
                    value={day}
                    onChange={(e) => {
                      change(e.target.value);
                      setOriginal(undefined);
                    }}
                  />
                  {!photo ? (
                    <p>此日期暂无{angles[angle]}照片</p>
                  ) : renderImages ? (
                    <>
                      <PrivateImage
                        id={photo.id}
                        variant="thumbnail"
                        alt={`${day}${angles[angle]}照片`}
                      />
                      <Button
                        onClick={() =>
                          setOriginal(
                            original === photo.id ? undefined : photo.id,
                          )
                        }
                      >
                        {original === photo.id ? "收起原图" : "查看原图"}
                      </Button>
                    </>
                  ) : (
                    <p role="status">正在核对照片访问权限…</p>
                  )}
                </section>
              );
            })}
          </div>
          {original && renderImages && items.some((p) => p.id === original) && (
            <section aria-label="所选照片原图">
              <PrivateImage
                id={original}
                variant="original"
                alt="所选照片原图"
              />
            </section>
          )}
          <h2 id="collection">照片管理</h2>
          {!relation && editable && (
            <p>当前没有教练，照片由你保管。绑定后历史照片需逐张授权。</p>
          )}
          <ul className="record-list">
            {[...items]
              .sort((a, b) => b.takenOn.localeCompare(a.takenOn))
              .map((photo) => (
                <li key={photo.id}>
                  <span>
                    {photo.takenOn} · {angles[photo.angle]} ·{" "}
                    {photo.sharedWithCurrentCoach
                      ? "当前教练可见"
                      : "仅自己可见"}
                  </span>
                  {editable && (
                    <div className="actions">
                      {relation && (
                        <Button
                          disabled={busy}
                          onClick={() =>
                            void mutate(async () => {
                              const path = {
                                photoId: photo.id,
                                relationshipId: relation,
                              };
                              if (photo.sharedWithCurrentCoach)
                                checked(
                                  await api.DELETE(
                                    "/api/v1/photos/{photoId}/grants/{relationshipId}",
                                    {
                                      params: {
                                        path,
                                        header: {
                                          "X-FitNourish-Request": "web",
                                        },
                                      },
                                    },
                                  ),
                                );
                              else {
                                checked(
                                  await api.PUT(
                                    "/api/v1/photos/{photoId}/grants/{relationshipId}",
                                    {
                                      params: {
                                        path,
                                        header: {
                                          "X-FitNourish-Request": "web",
                                          "Idempotency-Key":
                                            requestKey.keyFor(path),
                                        },
                                      },
                                    },
                                  ),
                                );
                                requestKey.resetKey();
                              }
                            })
                          }
                        >
                          {photo.sharedWithCurrentCoach
                            ? "撤回当前教练授权"
                            : "授权给当前教练"}
                        </Button>
                      )}
                      <Button
                        className="danger"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              `删除 ${photo.takenOn} 的${angles[photo.angle]}照片？原图和缩略图将停止访问。`,
                            )
                          )
                            void mutate(async () => {
                              checked(
                                await api.DELETE("/api/v1/photos/{photoId}", {
                                  params: {
                                    path: { photoId: photo.id },
                                    header: { "X-FitNourish-Request": "web" },
                                  },
                                }),
                              );
                              if (original === photo.id) setOriginal(undefined);
                            });
                        }}
                      >
                        删除照片
                      </Button>
                    </div>
                  )}
                </li>
              ))}
          </ul>
          {query.hasNextPage && (
            <Button
              className="secondary"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              载入更多日期
            </Button>
          )}
          <p>对比仅使用已载入的照片；缺失日期可载入更多后重试。</p>
        </>
      )}
    </section>
  );
}

function UploadPhoto({
  studentId,
  saved,
}: {
  studentId: string;
  saved: () => Promise<unknown>;
}) {
  const [day, setDay] = useState(businessToday());
  const [angle, setAngle] = useState<Angle>("front");
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const requestKey = useRequestKey();
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file) return;
        setBusy(true);
        setError(undefined);
        setNotice("");
        try {
          const form = new FormData();
          form.append("takenOn", day);
          form.append("angle", angle);
          form.append("file", file);
          const response = await fetch(
            `/api/v1/students/${encodeURIComponent(studentId)}/photos`,
            {
              method: "POST",
              body: form,
              credentials: "same-origin",
              headers: {
                "X-FitNourish-Request": "web",
                "Idempotency-Key": requestKey.keyFor({
                  day,
                  angle,
                  name: file.name,
                  size: file.size,
                  lastModified: file.lastModified,
                }),
              },
            },
          );
          const result: unknown = await response.json();
          if (!response.ok) throw new ApiFailure(result as ApiError);
          requestKey.resetKey();
          setNotice("照片已保存。请核对当前教练可见状态。");
          await saved();
        } catch (reason) {
          setError(reason);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 id="upload">上传进度照片</h2>
      <p>
        JPEG、PNG 或 WebP，最多 10 MiB、2400
        万像素，限静态图片。去除拍摄元数据并保存完整分辨率副本。
      </p>
      <p className="privacy">
        如有当前教练，拍摄日期在本次指导开始当天或之后的照片会自动向该教练开放。更早的照片默认仅自己可见。可逐张撤回授权。
      </p>
      <ErrorNotice error={error} />
      {notice && <p role="status">{notice}</p>}
      <fieldset disabled={busy}>
        <Input
          id="photo-day"
          label="拍摄日期"
          type="date"
          required
          max={businessToday()}
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
        <div className="field">
          <label htmlFor="photo-angle">拍摄角度</label>
          <select
            id="photo-angle"
            value={angle}
            onChange={(e) => setAngle(e.target.value as Angle)}
          >
            {Object.entries(angles).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <Input
          id="photo-file"
          label="照片文件"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
          onChange={(e) => {
            setFile(e.target.files?.[0]);
            requestKey.resetKey();
          }}
        />
        <Button disabled={!file}>{busy ? "正在上传…" : "保存照片"}</Button>
      </fieldset>
    </form>
  );
}
