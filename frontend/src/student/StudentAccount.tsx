import type { ReactNode } from "react";
import { Link, useLoaderData } from "react-router";
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  KeyRound,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Button } from "../../preview/ui/button";
import type { Identity } from "../api";
import { useMyProfile } from "../profiles/useMyProfile";
import { isAccessFailure } from "../requests";
import { StudentAvatar } from "./StudentAvatar";
export function StudentAccount({ logout }: { logout: ReactNode }) {
  const me = useLoaderData<Identity>(),
    profile = useMyProfile(me),
    name = !isAccessFailure(profile.error)
      ? profile.data?.basic.displayName || "我的账号"
      : "我的账号";
  return (
    <div className="student-account-page">
      <div className="student-subpage-heading">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/student" aria-label="返回今日">
            <ArrowLeft size={21} />
          </Link>
        </Button>
        <h1>账号与设置</h1>
      </div>
      <section className="student-account-identity">
        <StudentAvatar name={name} accountId={me.id} size={66} />
        <div>
          <h2>{name}</h2>
          <span>
            <UserRound size={13} />
            学员账号
          </span>
        </div>
      </section>
      <section className="student-account-group">
        <h2>登录信息</h2>
        <div className="student-account-email">
          <Mail size={19} />
          <div>
            <span>登录邮箱</span>
            <strong>{me.email}</strong>
          </div>
        </div>
        <Link to="/password">
          <KeyRound size={19} />
          <div>
            <strong>修改密码</strong>
            <span>更新你的登录密码</span>
          </div>
          <ChevronRight size={17} />
        </Link>
      </section>
      <section className="student-account-group">
        <h2>个人与指导</h2>
        {(
          [
            ["/student/profile", "个人资料", "训练条件与饮食习惯", UserRound],
            [
              "/student/relationships",
              "我的教练",
              "联系教练与查看指导",
              ShieldCheck,
            ],
            ["/student/notifications", "通知", "指导变化与资料建议", Bell],
          ] as const
        ).map(([to, title, subtitle, Icon]) => {
          return (
            <Link key={to} to={to}>
              <Icon size={19} />
              <div>
                <strong>{title}</strong>
                <span>{subtitle}</span>
              </div>
              <ChevronRight size={17} />
            </Link>
          );
        })}
      </section>
      <div className="student-account-logout">{logout}</div>
    </div>
  );
}
