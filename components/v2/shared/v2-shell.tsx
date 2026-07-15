import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Building2, CreditCard, LayoutDashboard, Smartphone } from "lucide-react";
import { v2Routes } from "@/lib/v2/routes";
import { roleLabel } from "@/lib/v2/permissions";
import type { Role } from "@/lib/v2/types";
import { RoleSwitcher } from "@/components/v2/prototype/role-switcher";

const topNav: { label: string; href: string; icon: LucideIcon }[] = [
  { label: "Partner Admin", href: v2Routes.groupAdmin, icon: LayoutDashboard },
  { label: "B2B Sign-up", href: v2Routes.b2bSignup, icon: Building2 },
  { label: "Distributor", href: v2Routes.distributorAdmin("nova-market"), icon: CreditCard },
  { label: "App Preview", href: v2Routes.distributorApp("nova-market"), icon: Smartphone },
];

export function V2Shell({
  children,
  role = "group_admin",
  scope = "mCards Partner Network",
}: {
  children: React.ReactNode;
  role?: Role;
  scope?: string;
}) {
  return (
    <div className="min-h-screen bg-[#f5f7f6] text-zinc-950">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <Link href={v2Routes.home} className="text-base font-semibold">
              mCards v2
            </Link>
            <p className="mt-1 text-sm text-zinc-500">
              {scope} · {roleLabel(role)}
            </p>
          </div>
          <nav className="flex flex-wrap gap-2">
            <RoleSwitcher fallback={role} />
            {topNav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex h-9 items-center gap-2 rounded-md border bg-white px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <item.icon className="size-4" />
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}
