import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Stand-ins: the form makes a Supabase client and reads the page address when it renders. The
// links and wording tested here depend on neither.
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

import { LoginForm } from "./login-form";

const html = renderToStaticMarkup(<LoginForm />);

describe("LoginForm", () => {
  it("links to the Terms of Service and Privacy Policy pages", () => {
    expect(html).toMatch(/<a [^>]*href="\/terms"[^>]*>Terms of Service<\/a>/);
    expect(html).toMatch(/<a [^>]*href="\/privacy"[^>]*>Privacy Policy<\/a>/);
  });

  // The button says "Login with Google": there is no "continue" to click (design 2026-12-13 §4.4).
  it("says signing in means agreeing to them", () => {
    expect(html).toContain("By signing in, you agree to our");
    expect(html).not.toContain("By clicking continue");
  });
});
