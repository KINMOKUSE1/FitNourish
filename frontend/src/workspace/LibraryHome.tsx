import { Link, useLoaderData } from "react-router";
import type { Identity } from "../api";
import { Dumbbell, Salad, ClipboardList, ArrowUpRight } from "lucide-react";
export function LibraryHome() {
  const me = useLoaderData<Identity>();
  return (
    <section className="dashboard">
      <div className="page-title">
        <h1>资料库</h1>
      </div>
      <div className="quick-grid">
        {me.role === "coach" && (
          <Link to="/coach/templates">
            <ClipboardList />
            私人训练模板
            <ArrowUpRight />
          </Link>
        )}
        <Link to={"/" + me.role + "/library/exercises"}>
          <Dumbbell />
          公共动作
          <ArrowUpRight />
        </Link>
        <Link to={"/" + me.role + "/library/foods"}>
          <Salad />
          公共食物
          <ArrowUpRight />
        </Link>
      </div>
    </section>
  );
}
