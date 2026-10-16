import { UserRound } from "lucide-react";

const anonymousGradients = [
  "from-blue-500 to-cyan-400",
  "from-violet-500 to-fuchsia-400",
  "from-emerald-500 to-teal-400",
  "from-orange-500 to-amber-400",
  "from-rose-500 to-pink-400",
  "from-indigo-500 to-blue-400",
];

export default function AuthorAvatar({
  avatar,
  anonymous,
  label,
  size = "md",
}: {
  avatar: string;
  anonymous: boolean;
  label: string;
  size?: "sm" | "md";
}) {
  const dimensions = size === "sm" ? "h-8 w-8" : "h-10 w-10";
  if (!anonymous && avatar) {
    return <img src={avatar} alt="" className={`${dimensions} shrink-0 rounded-full object-cover`} />;
  }
  if (!anonymous) {
    return (
      <div className={`${dimensions} flex shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-bold text-slate-600`}>
        {label.slice(0, 1).toUpperCase() || <UserRound className="h-4 w-4" />}
      </div>
    );
  }
  const seed = avatar || label;
  const index = Array.from(seed).reduce((total, character) => total + character.charCodeAt(0), 0) % anonymousGradients.length;
  return (
    <div title="匿名头像" className={`${dimensions} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${anonymousGradients[index]} text-white shadow-sm`}>
      <UserRound className={size === "sm" ? "h-4 w-4" : "h-5 w-5"} />
    </div>
  );
}
