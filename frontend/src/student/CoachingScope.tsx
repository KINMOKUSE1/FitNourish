import {
  Camera,
  ClipboardList,
  LockKeyhole,
  CalendarDays,
  MessageCircle,
} from "lucide-react";
export function CoachingScope({ ending = false }: { ending?: boolean }) {
  const rows = ending
    ? [
        {
          Icon: CalendarDays,
          title: "后续计划停止",
          body: "今天尚未开始及未来的任务移除，已有实绩和原计划保留。",
        },
        {
          Icon: MessageCircle,
          title: "历史私聊保留",
          body: "原私聊改为只读，之后仍能回看。",
        },
        {
          Icon: LockKeyhole,
          title: "原教练停止访问",
          body: "不再能看你的档案、实绩、照片与记录评论。",
        },
      ]
    : [
        {
          Icon: ClipboardList,
          title: "教练能了解你的情况",
          body: "共享档案、身体测量、训练与饮食实绩。",
        },
        {
          Icon: Camera,
          title: "历史照片由你决定",
          body: "历史照片可逐张授权或撤回；拍摄日在指导期内的新照片默认共享。",
        },
        {
          Icon: LockKeyhole,
          title: "私人历史不会转交",
          body: "旧计划、私聊、记录评论和私人备注不共享给新教练。",
        },
      ];
  return (
    <div className="student-coaching-scope">
      {rows.map(({ Icon, title, body }) => (
        <div key={title}>
          <span>
            <Icon size={18} />
          </span>
          <div>
            <strong>{title}</strong>
            <p>{body}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
