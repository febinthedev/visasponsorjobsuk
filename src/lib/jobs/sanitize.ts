// Job descriptions are HTML written by employers' hiring systems, shown on our pages. Only plain
// text formatting is kept: no scripts, styles, embeds, images or event handlers, and links only to
// http(s)/mailto, opened in a new tab without passing on our page.
import sanitizeHtml from "sanitize-html";

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li", "h2", "h3", "h4", "h5", "h6", "blockquote", "a", "table", "thead", "tbody", "tr", "th", "td"],
  allowedAttributes: { a: ["href", "target", "rel"] },
  allowedSchemes: ["http", "https", "mailto"],
  disallowedTagsMode: "discard",
  nonTextTags: ["script", "style", "textarea", "option", "noscript", "iframe", "object", "embed", "svg"],
  transformTags: {
    h1: "h2",
    a: (tagName, attribs): sanitizeHtml.Tag => ({
      tagName,
      // (this runs before the library's own scheme check, so check here too)
      attribs: /^(https?:|mailto:)/i.test(attribs.href?.trim() ?? "") ? { href: attribs.href, target: "_blank", rel: "noopener noreferrer nofollow" } : ({} as sanitizeHtml.Attributes),
    }),
  },
};

export const sanitizeDescription = (html: string) => sanitizeHtml(html, OPTIONS);
