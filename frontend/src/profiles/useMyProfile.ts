import { useQuery } from "@tanstack/react-query";
import { api, type Identity } from "../api";
import { checked, useRefreshOnFocus } from "../requests";
export function useMyProfile(me: Identity) {
  const query = useQuery({
    queryKey: ["student-profile", me.id],
    queryFn: async () => checked(await api.GET("/api/v1/me/profile")),
  });
  useRefreshOnFocus(query.refetch);
  return query;
}
