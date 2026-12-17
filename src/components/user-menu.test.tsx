import { describe, expect, it, vi } from "vitest";

// Signing out talks to Supabase; these tests only look at the menu's links.
vi.mock("@/app/auth/actions", () => ({ signOut: vi.fn() }));

import { accountLinks } from "./user-menu";

// The open menu is drawn in a portal, which a test can't render, so the links are tested as a list.
describe("the account menu", () => {
  it("offers Create posts to an admin", () => {
    expect(accountLinks(true).map(({ href, label }) => [href, label])).toEqual([["/profile", "Profile"], ["/admin/posts", "Create posts"]]);
  });

  it("doesn't offer it to anyone else", () => {
    expect(accountLinks(false).map(({ href, label }) => [href, label])).toEqual([["/profile", "Profile"]]);
  });
});
