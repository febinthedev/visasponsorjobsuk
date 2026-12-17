// One slide of a post: the PNG that gets saved and posted. Admins only. Anyone else, and any slide
// that doesn't exist, gets a plain 404, so nothing about the posts is given away.
import { db } from "@/db";
import { isAdmin } from "@/lib/auth/admin";
import { renderSlide } from "@/lib/posts/draw/render";
import { getPost } from "@/lib/posts/store";
import { slideWords } from "@/lib/posts/words";

const whole = (text: string) => (/^[1-9]\d{0,8}$/.test(text) ? Number(text) : null);
const missing = () => new Response("Not found", { status: 404 });

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  if (!(await isAdmin())) return missing();
  const { id, n } = await params;
  const [postId, slide] = [whole(id), whole(n)];
  const post = postId && slide ? await getPost(db, postId) : null;
  if (!post?.facts || slide! > slideWords(post.facts, post.design).length) return missing();
  const png = await renderSlide(post.facts, post.design, post.id, slide!);
  // Private: the browser may keep it, but no shared cache between here and the admin's phone.
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" } });
}
