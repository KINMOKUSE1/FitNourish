import { useEffect, useState } from "react";
import { api } from "../api";
import { ApiFailure, ErrorNotice } from "../requests";
import type { ApiError } from "../api";

export function PrivateImage(props: {
  id: string;
  variant: "original" | "thumbnail";
  alt: string;
}) {
  return <ImageContent key={`${props.id}:${props.variant}`} {...props} />;
}
function ImageContent({
  id,
  variant,
  alt,
}: {
  id: string;
  variant: "original" | "thumbnail";
  alt: string;
}) {
  const [result, setResult] = useState<{ url: string } | { error: unknown }>();
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    void (async () => {
      try {
        const response = await api.GET("/api/v1/photos/{photoId}/content", {
          signal: controller.signal,
          parseAs: "blob",
          params: { path: { photoId: id }, query: { variant } },
        });
        if (response.error) throw new ApiFailure(response.error as ApiError);
        if (!controller.signal.aborted && response.data) {
          url = URL.createObjectURL(response.data);
          setResult({ url });
        }
      } catch (error) {
        if (!controller.signal.aborted) setResult({ error });
      }
    })();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, variant]);
  return result && "url" in result ? (
    <img className="private-photo" src={result.url} alt={alt} />
  ) : result && "error" in result ? (
    <ErrorNotice error={result.error} />
  ) : (
    <p role="status">正在读取照片…</p>
  );
}
