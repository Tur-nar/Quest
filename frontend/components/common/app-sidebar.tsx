"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  Compass,
  Loader2,
  LogOut,
  Settings,
  SunMedium,
  Trash2,
} from "lucide-react";
import { BrandMark } from "@/components/common/brand-mark";
import { LiquidGlass } from "@/components/common/liquid-glass";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { toast } from "@/components/ui/toast";
import { APP_ROUTES, AUTH_ROUTES } from "@/constants/routes";
import { useSignOut } from "@/hooks/auth/use-auth";
import { useMe } from "@/hooks/me/use-me";
import { useTrash } from "@/hooks/quests/use-quests";

const NAV_ITEMS = [
  {
    label: "Quests",
    href: APP_ROUTES.QUESTS,
    icon: Compass,
    enabled: true,
    showTrashBadge: false,
  },
  {
    label: "Trash",
    href: APP_ROUTES.TRASH,
    icon: Trash2,
    enabled: true,
    showTrashBadge: true,
  },
  {
    label: "Today",
    href: "/today",
    icon: SunMedium,
    enabled: false,
    showTrashBadge: false,
  },
  {
    label: "Timeline",
    href: "/timeline",
    icon: CalendarDays,
    enabled: false,
    showTrashBadge: false,
  },
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
    enabled: false,
    showTrashBadge: false,
  },
] as const;

function getInitials(name: string | undefined, email: string | undefined): string {
  const source = (name?.trim() || email?.trim() || "Q").split(/\s+/);
  if (source.length >= 2) {
    return `${source[0][0] ?? ""}${source[1][0] ?? ""}`.toUpperCase();
  }
  return source[0].slice(0, 2).toUpperCase();
}

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: me } = useMe();
  const { data: trashItems = [] } = useTrash(Boolean(me?.user.id));
  const { mutate: signOut, isPending: isSigningOut } = useSignOut();

  const handleSignOut = () => {
    signOut(undefined, {
      onSuccess: () => {
        router.replace(AUTH_ROUTES.SIGN_IN);
      },
      onError: (error: Error) => {
        toast.add({
          title: error.message || "Could not sign out.",
          type: "error",
        });
      },
    });
  };

  return (
    <Sidebar
      variant="floating"
      collapsible="icon"
      className="**:data-[slot=sidebar-inner]:bg-transparent [&_[data-slot=sidebar-inner]]:ring-0 [&_[data-slot=sidebar-inner]]:shadow-none"
    >
      <LiquidGlass
        radius={12}
        bezel={20}
        scale={76}
        tint="default"
        className="flex h-full w-full flex-col overflow-hidden"
      >
        <SidebarHeader className="border-b border-border/50 py-3.5">
          <Link
            href={APP_ROUTES.QUESTS}
            prefetch={false}
            className="flex items-center overflow-hidden rounded-lg px-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark className="group-data-[collapsible=icon]:[&>span]:hidden" />
          </Link>
        </SidebarHeader>

        <SidebarContent className="py-3">
          <SidebarGroup>
            <SidebarGroupLabel className="text-muted-foreground">
              Workspace
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;

                  if (!item.enabled) {
                    return (
                      <SidebarMenuItem key={item.label}>
                        <SidebarMenuButton
                          disabled
                          tooltip={`${item.label} (coming soon)`}
                          className="cursor-not-allowed opacity-55"
                        >
                          <Icon className="size-4" aria-hidden="true" />
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                        <SidebarMenuBadge className="text-[10px] text-muted-foreground">
                          Soon
                        </SidebarMenuBadge>
                      </SidebarMenuItem>
                    );
                  }

                  return (
                    <SidebarMenuItem key={item.label}>
                      <SidebarMenuButton
                        isActive={active}
                        tooltip={item.label}
                        render={<Link href={item.href} prefetch={false} />}
                        className={
                          active
                            ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground data-active:bg-primary data-active:text-primary-foreground"
                            : "hover:bg-foreground/5"
                        }
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        <span>{item.label}</span>
                      </SidebarMenuButton>
                      {item.showTrashBadge && trashItems.length > 0 && (
                        <SidebarMenuBadge
                          className={
                            active
                              ? "text-[11px] font-medium text-primary-foreground/90"
                              : "text-[11px] font-medium text-muted-foreground"
                          }
                        >
                          {trashItems.length}
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="border-t border-border/50 p-2.5">
          <div className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
            >
              {getInitials(me?.user.name, me?.user.email)}
            </span>
            <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
              <p className="truncate text-sm font-medium text-foreground">
                {me?.user.name || "Quest user"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {me?.user.email || ""}
              </p>
            </div>
          </div>

          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                disabled={isSigningOut}
                onClick={handleSignOut}
                tooltip="Sign out"
                className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              >
                {isSigningOut ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="size-4" aria-hidden="true" />
                )}
                <span>Sign out</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </LiquidGlass>
      <SidebarRail />
    </Sidebar>
  );
}
