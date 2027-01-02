import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccountIdentity } from "../coach/AccountIdentity";
import { api, type ApiError } from "../api";
import {
  ApiFailure,
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
} from "../requests";
import { UserRound, RotateCcw, Upload } from "lucide-react";
import { buttonVariants } from "../../preview/ui/button";
import { Button } from "../ui";

export function Avatar({
  accountId,
  editable = false,
  compact = false,
}: {
  accountId: string;
  editable?: boolean;
  compact?: boolean;
}) {
  const me = useAccountIdentity();
  const query = useQuery({
    queryKey: ["avatar", me.id, accountId],
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/accounts/{accountId}/avatar", {
          signal,
          params: { path: { accountId } },
        }),
      ),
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
  return (
    <section
      aria-label="头像"
      className={compact ? "profile-avatar" : undefined}
    >
      <h2>{editable ? "可选头像" : "头像"}</h2>
      <ErrorNotice error={query.error} />
      {!isAccessFailure(query.error) &&
        query.data &&
        visible &&
        !query.isFetching &&
        (query.data.id ? (
          <AvatarPicture key={query.data.id} id={query.data.id} />
        ) : compact ? (
          <div className="avatar-placeholder">
            <UserRound size={32} aria-hidden="true" />
            <span className="sr-only">暂无头像</span>
          </div>
        ) : (
          <p>暂无头像</p>
        ))}
      {query.isFetching && <p role="status">正在核对头像…</p>}
      {editable && me.id === accountId && (
        <AvatarEditor
          compact={compact}
          currentId={query.data?.id ?? null}
          unavailable={!query.data || isAccessFailure(query.error)}
          refresh={async () => {
            await query.refetch();
          }}
        />
      )}
    </section>
  );
}

type Pending = {
  action: "upload" | "clear";
  expected: string | null;
  key: string;
  file?: File;
};
function AvatarEditor({
  compact = false,
  currentId,
  unavailable,
  refresh,
}: {
  compact?: boolean;
  currentId: string | null;
  unavailable: boolean;
  refresh: () => Promise<void>;
}) {
  const inputId = useId();
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const pending = useRef<Pending>(undefined);
  const mutate = async (action: "upload" | "clear") => {
    const intent =
      pending.current?.action === action
        ? pending.current
        : {
            action,
            expected: currentId,
            key: crypto.randomUUID(),
            file,
          };
    pending.current = intent;
    setBusy(true);
    setError(undefined);
    setNotice("");
    try {
      const headers = {
        "X-FitNourish-Request": "web",
        "Idempotency-Key": intent.key,
      };
      let response: Response;
      if (action === "upload" && intent.file) {
        const body = new FormData();
        body.append("file", intent.file);
        body.append("expectedAvatarId", intent.expected ?? "");
        response = await fetch("/api/v1/me/avatar", {
          method: "PUT",
          body,
          headers,
          credentials: "same-origin",
        });
      } else if (action === "clear" && intent.expected) {
        response = await fetch(
          `/api/v1/me/avatar?expectedAvatarId=${encodeURIComponent(intent.expected)}`,
          { method: "DELETE", headers, credentials: "same-origin" },
        );
      } else return;
      if (!response.ok)
        throw new ApiFailure((await response.json()) as ApiError);
      pending.current = undefined;
      setNotice(action === "upload" ? "头像已保存。" : "头像已清除。");
      await refresh();
    } catch (reason) {
      setError(reason);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void mutate("upload");
      }}
    >
      {compact ? (
        <p className="avatar-formats">JPG、PNG、WebP · 最大 10 MB</p>
      ) : (
        <p>
          选填，不计档案完成度。静态 JPEG、PNG 或 WebP，最多10
          MiB、2400万像素。头像随档案或有效邀请展示，与进度照片授权分开。
        </p>
      )}
      <ErrorNotice error={error} />
      {notice && <p role="status">{notice}</p>}
      <fieldset disabled={busy || unavailable}>
        <label
          htmlFor={inputId}
          className={
            compact
              ? buttonVariants({ variant: "outline", size: "sm" })
              : undefined
          }
        >
          {compact ? (
            <>
              <Upload size={14} aria-hidden="true" />
              选择头像<span className="sr-only">头像文件</span>
            </>
          ) : (
            "头像文件"
          )}
        </label>
        <input
          id={inputId}
          className={compact ? "sr-only" : undefined}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => {
            setFile(event.target.files?.[0]);
            pending.current = undefined;
            setNotice("");
          }}
        />
        {(!compact || file) && (
          <Button disabled={!file}>{busy ? "正在保存…" : "保存头像"}</Button>
        )}
        {currentId && (
          <Button type="button" onClick={() => void mutate("clear")}>
            清除头像
          </Button>
        )}
      </fieldset>
      {(!compact || !!error || unavailable) && (
        <Button
          type="button"
          aria-label={compact ? "重试读取头像" : undefined}
          title={compact ? "重试读取头像" : undefined}
          disabled={busy}
          onClick={async () => {
            pending.current = undefined;
            setError(undefined);
            await refresh();
          }}
        >
          {compact ? (
            <>
              <RotateCcw size={14} aria-hidden="true" />
              <span className="sr-only">重试读取头像</span>
            </>
          ) : (
            "重新核对头像"
          )}
        </Button>
      )}
    </form>
  );
}

export function InviteAvatar({ code }: { code: string }) {
  const [attempt, setAttempt] = useState(0);
  useRefreshOnFocus(async () => {
    setAttempt((value) => value + 1);
  });
  return <AvatarPicture key={`${code}:${attempt}`} inviteCode={code} />;
}

export function AvatarPicture({
  id,
  inviteCode,
  size = 96,
  fallback,
  onError,
}: {
  id?: string;
  inviteCode?: string;
  size?: number;
  fallback?: ReactNode;
  onError?: (error: unknown) => void;
}) {
  const [result, setResult] = useState<
    { url: string } | { error: unknown } | { empty: true }
  >();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    void (async () => {
      try {
        const response = inviteCode
          ? await api.POST("/api/v1/invitations/avatar", {
              signal: controller.signal,
              parseAs: "blob",
              body: { code: inviteCode },
              params: { header: { "X-FitNourish-Request": "web" } },
            })
          : await api.GET("/api/v1/avatars/{avatarId}/content", {
              signal: controller.signal,
              parseAs: "blob",
              params: { path: { avatarId: id! } },
            });
        if (controller.signal.aborted) return;
        if (response.response.status === 404) {
          setResult({ empty: true });
          return;
        }
        if (response.error) throw new ApiFailure(response.error as ApiError);
        if (response.data) {
          url = URL.createObjectURL(response.data);
          setResult({ url });
        }
      } catch (reason) {
        if (!controller.signal.aborted) setResult({ error: reason });
      }
    })();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, inviteCode, attempt]);
  useEffect(() => {
    if (result && "error" in result) onError?.(result.error);
  }, [result, onError]);
  return result && "url" in result ? (
    <img
      src={result.url}
      alt={inviteCode ? "邀请教练头像" : "头像"}
      width={size}
      height={size}
      style={{
        width: size,
        height: size,
        objectFit: "cover",
        borderRadius: "50%",
      }}
    />
  ) : result && "empty" in result ? (
    <>{fallback ?? <p>暂无头像</p>}</>
  ) : result && "error" in result && fallback ? (
    <>
      <span className="sr-only">
        {!onError && <ErrorNotice error={result.error} />}
      </span>
      {fallback}
    </>
  ) : result && "error" in result ? (
    <>
      {!onError && <ErrorNotice error={result.error} />}
      <Button onClick={() => setAttempt((value) => value + 1)}>
        重试读取头像
      </Button>
    </>
  ) : (
    <>{fallback ?? <p role="status">正在读取头像…</p>}</>
  );
}
