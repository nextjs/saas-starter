"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Users, Settings, Shield, Activity, Menu, House, LogOut, List } from "lucide-react";
import { useTranslations } from "next-intl";
import { mutate } from "swr";
import { signOut } from "@/app/(login)/actions";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

function NavLink({
  href,
  icon: Icon,
  isActive,
  onNavigate,
  className = "",
  children,
}: {
  href: string;
  icon: ComponentType<{ className?: string }>;
  isActive: boolean;
  onNavigate: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Button
      asChild
      variant={isActive ? "secondary" : "ghost"}
      className={`shadow-none w-full justify-start ${
        isActive ? "bg-gray-100 dark:bg-secondary" : ""
      } ${className}`}
    >
      <Link
        href={href}
        aria-current={isActive ? "page" : undefined}
        onClick={onNavigate}
      >
        <Icon className="h-4 w-4" />
        {children}
      </Link>
    </Button>
  );
}

const accordionTriggerClassName =
  "px-3 hover:no-underline hover:bg-gray-100 dark:hover:bg-secondary";

function SettingsMenu({
  pathname,
  onNavigate,
  onSignOut,
}: {
  pathname: string;
  onNavigate: () => void;
  onSignOut: () => Promise<void>;
}) {
  const t = useTranslations("Menu");
  const header = useTranslations("Header");
  const navItems = [
    { href: "/dashboard/team", icon: Users, label: t("team") },
    { href: "/dashboard/general", icon: Settings, label: t("general") },
    { href: "/dashboard/activity", icon: Activity, label: t("activity") },
    { href: "/dashboard/security", icon: Shield, label: t("security") },
  ];

  return (
    <AccordionItem value="settings" className="border-b-0">
      <AccordionTrigger className={accordionTriggerClassName}>
        <span className="flex items-center gap-2">
          <Settings className="h-4 w-4" />
          {t("settings")}
        </span>
      </AccordionTrigger>
      <AccordionContent className="space-y-1 pl-3">
        {navItems.map((item) => (
          <NavLink
            key={item.href}
            href={item.href}
            icon={item.icon}
            isActive={pathname === item.href}
            onNavigate={onNavigate}
          >
            {item.label}
          </NavLink>
        ))}
        <form action={onSignOut}>
          <Button type="submit" variant="ghost" className="w-full justify-start shadow-none">
            <LogOut className="h-4 w-4" />
            {header("signOut")}
          </Button>
        </form>
      </AccordionContent>
    </AccordionItem>
  );
}

function AdminMenu({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  const t = useTranslations("Menu");
  return (
    <AccordionItem value="admin" className="border-b-0">
      <AccordionTrigger className={accordionTriggerClassName}>
        <span className="flex items-center gap-2">
          <Shield className="h-4 w-4" />
          {t("admin")}
        </span>
      </AccordionTrigger>
      <AccordionContent className="space-y-1 pl-3">
        <NavLink
          href="/dashboard/admin/menus"
          icon={List}
          isActive={pathname === "/dashboard/admin/menus"}
          onNavigate={onNavigate}
        >
          {t("menus")}
        </NavLink>
      </AccordionContent>
    </AccordionItem>
  );
}

function Sidebar({
  pathname,
  isOpen,
  onNavigate,
  onSignOut,
}: {
  pathname: string;
  isOpen: boolean;
  onNavigate: () => void;
  onSignOut: () => Promise<void>;
}) {
  const t = useTranslations("Menu");
  return (
    <aside
      className={`w-64 bg-white lg:bg-gray-50 dark:bg-background lg:dark:bg-background border-r border-gray-200 dark:border-border lg:block ${
        isOpen ? "block" : "hidden"
      } lg:relative absolute inset-y-0 left-0 z-40 transform transition-transform duration-300 ease-in-out lg:translate-x-0 ${
        isOpen ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <nav className="h-full overflow-y-auto p-4">
        <NavLink
          href="/dashboard"
          icon={House}
          isActive={pathname === "/dashboard"}
          onNavigate={onNavigate}
          className="mb-2"
        >
          {t("welcome")}
        </NavLink>
        <Accordion
          type="single"
          collapsible
          defaultValue={pathname.startsWith("/dashboard/admin") ? "admin" : "settings"}
        >
          <SettingsMenu pathname={pathname} onNavigate={onNavigate} onSignOut={onSignOut} />
          <AdminMenu pathname={pathname} onNavigate={onNavigate} />
        </Accordion>
      </nav>
    </aside>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const t = useTranslations("Menu");

  async function handleSignOut() {
    await signOut();
    mutate("/api/user");
    router.push("/");
  }

  return (
    <div className="flex flex-col min-h-[calc(100dvh-68px)] max-w-7xl mx-auto w-full">
      {/* Mobile header */}
      <div className="lg:hidden flex items-center justify-between bg-white dark:bg-background border-b border-gray-200 dark:border-border p-4">
        <div className="flex items-center">
          <span className="font-medium">
            {pathname === "/dashboard"
              ? t("welcome")
              : t("settings")}
          </span>
        </div>
        <Button
          className="-mr-3"
          variant="ghost"
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        >
          <Menu className="h-6 w-6" />
          <span className="sr-only">{t("toggleSidebar")}</span>
        </Button>
      </div>

      <div className="flex flex-1 overflow-hidden h-full">
        <Sidebar
          pathname={pathname}
          isOpen={isSidebarOpen}
          onNavigate={() => setIsSidebarOpen(false)}
          onSignOut={handleSignOut}
        />

        {/* Main content */}
        <main className="flex-1 overflow-y-auto p-0 lg:p-4">{children}</main>
      </div>
    </div>
  );
}
