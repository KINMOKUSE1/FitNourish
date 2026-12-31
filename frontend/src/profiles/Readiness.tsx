import {Dumbbell,Utensils} from "lucide-react";
import { Link } from "react-router";
import type { Profile } from "./fields";

export function PreparationStatus({
  profile,
  compact = false,
  editable = true,
}: {
  profile: Profile;
  compact?: boolean;
  editable?: boolean;
}) {
  return (
    <section aria-label="资料准备状态" className="preparation-status">
      {(["training", "nutrition"] as const).map((kind) => {
        const state = profile.readiness[kind];
        return (
          <div key={kind}>
            <p>
              {kind==="training"?<Dumbbell size={14} aria-hidden="true"/>:<Utensils size={14} aria-hidden="true"/>}
              {kind === "training" ? "训练" : "营养"}资料：
              {state.ready ? "已齐全" : `尚缺 ${state.missingFields.length} 项`}
            </p>
            {!compact && !state.ready && (
              <details>
                <summary>
                  查看{kind === "training" ? "训练" : "营养"}缺项
                </summary>
                <ul>
                  {state.missingFields.map((item) => (
                    <li key={item.path}>
                      {editable ? (
                        <Link to={`/student/profile?step=${item.step}`}>
                          {item.label}
                        </Link>
                      ) : (
                        item.label
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        );
      })}
    </section>
  );
}
