"use client";

import Link from "next/link";
import { ImagesIcon, LogOutIcon, UserIcon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/app/auth/actions";
import { initials } from "@/lib/auth/display";

// The menu's pages. Only an admin can make Instagram posts.
export const accountLinks = (isAdmin: boolean) => [
  { href: "/profile", label: "Profile", Icon: UserIcon },
  ...(isAdmin ? [{ href: "/admin/posts", label: "Create posts", Icon: ImagesIcon }] : []),
];

type UserMenuProps = {
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  isAdmin: boolean;
};

export function UserMenu({ name, email, avatarUrl, isAdmin }: UserMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="rounded-full" aria-label="Open account menu" />}
      >
        <Avatar className="cursor-pointer">
          {avatarUrl && <AvatarImage src={avatarUrl} alt="" referrerPolicy="no-referrer" />}
          <AvatarFallback>{initials(name, email)}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            {name && <span className="truncate text-sm text-foreground">{name}</span>}
            {email && <span className="truncate">{email}</span>}
            {isAdmin && <span>Admin</span>}
          </DropdownMenuLabel>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          {accountLinks(isAdmin).map(({ href, label, Icon }) => (
            <DropdownMenuLinkItem key={href} closeOnClick render={<Link href={href} />}>
              <Icon />
              {label}
            </DropdownMenuLinkItem>
          ))}
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => signOut()}>
            <LogOutIcon />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
