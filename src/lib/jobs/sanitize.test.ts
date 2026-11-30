import { describe, expect, it } from "vitest";
import { sanitizeDescription } from "./sanitize";

describe("sanitizeDescription", () => {
  it("keeps the formatting people need to read the ad", () => {
    const html = "<h3>About you</h3><p>You have <strong>5+ years</strong> of <em>Python</em>.</p><ul><li>One</li><li>Two</li></ul>";
    expect(sanitizeDescription(html)).toBe(html);
  });

  it("removes scripts, styles and embedded content entirely", () => {
    expect(sanitizeDescription('<p>Hi</p><script>alert(1)</script><style>p{}</style><iframe src="https://x"></iframe>')).toBe("<p>Hi</p>");
  });

  it("removes event handlers, inline styles and classes", () => {
    expect(sanitizeDescription('<p onclick="steal()" style="color:red" class="x">Hi</p>')).toBe("<p>Hi</p>");
  });

  it("removes unsafe links and opens safe ones in a new tab without passing on our page", () => {
    expect(sanitizeDescription('<a href="javascript:alert(1)">x</a>')).toBe("<a>x</a>");
    expect(sanitizeDescription('<a href="https://example.com/benefits">Benefits</a>')).toBe(
      '<a href="https://example.com/benefits" target="_blank" rel="noopener noreferrer nofollow">Benefits</a>',
    );
  });

  it("drops images (tracking pixels, logos) and turns a top-level heading into a section heading", () => {
    expect(sanitizeDescription('<h1>Role</h1><img src="https://t.example/pixel.gif">')).toBe("<h2>Role</h2>");
  });
});
