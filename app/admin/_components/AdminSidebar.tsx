"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AdminIcon, type AdminIconName } from "./AdminIcon";

const items: { href: string; label: string; icon: AdminIconName }[] = [
  { href: "/admin", label: "Overview", icon: "home" },
  { href: "/admin/verifications", label: "Verifications", icon: "check" },
  { href: "/admin/incidents", label: "Incidents", icon: "file" },
  { href: "/admin/cases", label: "Cases", icon: "cases" },
  { href: "/admin/map", label: "Map", icon: "map" },
  { href: "/admin/analytics", label: "Trends", icon: "chart" },
  { href: "/admin/users", label: "Users", icon: "users" },
  { href: "/admin/police", label: "Police officers", icon: "shield" },
  { href: "/admin/research", label: "Research data", icon: "research" },
];

export function AdminSidebar({
  isOpen,
  onClose,
  email,
  onLogout,
}: {
  isOpen: boolean;
  onClose: () => void;
  email?: string;
  onLogout: () => void;
}) {
  const pathname = usePathname();

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col bg-ink text-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
        isOpen ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <div className="flex items-start justify-between px-5 pb-5 pt-6">
        <Image src="/wordmark.png" alt="CrimeBook" width={132} height={57} className="brightness-0 invert" />
        <button type="button" aria-label="Close menu" className="flex h-11 w-11 items-center justify-center lg:hidden" onClick={onClose}>
          <AdminIcon name="close" className="h-6 w-6" />
        </button>
      </div>
      <nav aria-label="Main" className="flex-1 overflow-y-auto">
        <ul>
          {items.map((item) => {
            const active =
              item.href === "/admin" ? pathname === "/admin" : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onClose}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-12 items-center gap-3 px-5 text-base ${
                    active ? "bg-white font-bold text-ink" : "font-semibold hover:bg-brand"
                  }`}
                >
                  <AdminIcon name={item.icon} className="h-6 w-6 shrink-0" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="px-5 pb-2 pt-4">
        <p className="truncate text-sm text-sky" title={email}>
          {email}
        </p>
        <button type="button" className="min-h-11 text-base font-bold underline underline-offset-4" onClick={onLogout}>
          Sign out
        </button>
      </div>
    </aside>
  );
}
