import Link from "next/link";
import { NotificationsBell } from "@/components/notifications-bell";
import { UserMenu } from "@/components/user-menu";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/70 bg-zinc-50/80 backdrop-blur print:hidden">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
          <Logo />
          <span className="text-[15px] font-semibold tracking-tight">StudySpot</span>
        </Link>
        <div className="flex items-center gap-2">
          <NotificationsBell />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 28 28" className="size-7" aria-hidden>
      <rect width="28" height="28" rx="8" className="fill-indigo-600" />
      <rect x="6" y="7" width="7" height="6" rx="1.8" className="fill-white" />
      <rect x="15" y="7" width="7" height="6" rx="1.8" className="fill-indigo-300" />
      <rect x="6" y="15" width="7" height="6" rx="1.8" className="fill-indigo-300" />
      <rect x="15" y="15" width="7" height="6" rx="1.8" className="fill-emerald-300" />
    </svg>
  );
}
