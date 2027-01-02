import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLoaderData } from "react-router";
import { Avatar, AvatarFallback } from "../../preview/ui/avatar";
import { AvatarPicture } from "../avatars/Avatar";
import { api, type Identity } from "../api";
import {
  checked,
  ErrorNotice,
  isAccessFailure,
  useRefreshOnFocus,
} from "../requests";
export function StudentAvatar({
  name,
  accountId,
  inviteCode,
  size = 64,
  onError,
}: {
  name: string;
  accountId?: string;
  inviteCode?: string;
  size?: number;
  onError?: (error: unknown) => void;
}) {
  const me = useLoaderData<Identity | null>();
  const [visible, setVisible] = useState(document.visibilityState !== "hidden");
  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const query = useQuery({
    queryKey: ["avatar", me?.id, accountId],
    enabled: !!me && !!accountId && !inviteCode && visible,
    queryFn: async ({ signal }) =>
      checked(
        await api.GET("/api/v1/accounts/{accountId}/avatar", {
          signal,
          params: { path: { accountId: accountId! } },
        }),
      ),
    refetchInterval: visible ? 5000 : false,
    refetchIntervalInBackground: false,
  });
  useRefreshOnFocus(query.refetch, !!accountId && !inviteCode && visible);
  const fallback = (
    <Avatar style={{ width: size, height: size }}>
      <AvatarFallback
        className="bg-[#ece5da] text-[#907356]"
        style={{ fontSize: Math.max(16, size / 3) }}
      >
        {name.slice(0, 1) || "我"}
      </AvatarFallback>
    </Avatar>
  );
  return (
    <span
      className="student-person-picture"
      style={{ width: size, height: size }}
    >
      {!visible ? (
        fallback
      ) : isAccessFailure(query.error) ? (
        <>
          <span className="sr-only">
            <ErrorNotice error={query.error} />
          </span>
          {fallback}
        </>
      ) : inviteCode ? (
        <AvatarPicture
          key={inviteCode}
          inviteCode={inviteCode}
          onError={onError}
          size={size}
          fallback={fallback}
        />
      ) : query.data?.id ? (
        <AvatarPicture
          key={query.data.id}
          id={query.data.id}
          size={size}
          fallback={fallback}
        />
      ) : (
        fallback
      )}
    </span>
  );
}
