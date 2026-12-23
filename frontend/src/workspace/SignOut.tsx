import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { LogOut } from "lucide-react";
import { api } from "../api";
export function SignOut() {
  const q = useQueryClient(),
    navigate = useNavigate(),
    [busy, B] = useState(false),
    [error, E] = useState("");
  return (
    <>
      <button
        disabled={busy}
        onClick={async () => {
          B(true);
          try {
            const r = await api.DELETE("/api/v1/sessions/current", {
              params: { header: { "X-FitNourish-Request": "web" } },
            });
            if (r.error) throw Error();
            q.clear();
            await navigate("/login", { replace: true });
          } catch {
            E("退出失败，请重试。");
          } finally {
            B(false);
          }
        }}
      >
        <LogOut />
        退出登录
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
