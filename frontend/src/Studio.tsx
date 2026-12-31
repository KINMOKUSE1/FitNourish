import { Search, UserRoundPlus } from "lucide-react";
import { Link } from "react-router";
export function Initial({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="fn-initial">
      {Array.from(name.trim())[0] || "人"}
    </span>
  );
}
export function InviteLink() {
  return (
    <Link className="fn-primary" to="/coach/invitations">
      <UserRoundPlus />
      邀请学员
    </Link>
  );
}
export function NameSearch({
  value,
  onChange,
  placeholder = "搜索学员姓名",
}: {
  value: string;
  onChange: (s: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="fn-search">
      <Search />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function Track() {
  return (
    <svg
      viewBox="0 0 400 136"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="fn-track"
    >
      <g
        fill="none"
        stroke="currentColor"
        transform="translate(58 -18) rotate(-34 200 68)"
      >
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            d={`M-100 ${i * 10 - 18} H137 a${170 - i * 10} ${170 - i * 10} 0 0 1 ${170 - i * 10} ${170 - i * 10} v170`}
          />
        ))}
        <path strokeWidth="18" d="M-100 90H137a62 62 0 0 1 62 62v170" />
      </g>
    </svg>
  );
}
