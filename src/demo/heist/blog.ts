import { hyperlink, type Tree, type TreeNode } from '../../terminal';
import { renderMarkdown } from './markdown';

export type BlogPost = {
  slug: string;
  title: string;
  description: string;
  pubDate: string;
  body: string;
};

export const POSTS_URL = 'https://zavjs.github.io/posts.json';
export const POST_URL_PREFIX = 'https://zavjs.github.io/';

/** The canonical URL of a post on the author's site. Terminal uses this to
 *  add a "read on the site" link in the header of `cat <slug>.md`. */
export const postPermalink = (slug: string): string => `${POST_URL_PREFIX}${slug}/`;

const formatHeader = (post: BlogPost): string => {
  const date = post.pubDate.slice(0, 10);
  const banner = `\x1b[1m\x1b[44m\x1b[97m  ${post.title}  \x1b[0m`;
  // SGR reset before the link so the anchor isn't rendered with the meta
  // line's dim/gray style — otherwise the inline color on the inner span
  // overrides the `.link` class and the link blends into the header.
  const permalink = hyperlink(postPermalink(post.slug), 'read on the site');
  const meta = `\x1b[2m\x1b[90m${date} · \x1b[0m${permalink}`;
  const desc = post.description
    ? `\n\x1b[2m\x1b[90m${post.description}\x1b[0m`
    : '';
  return `${banner}\n${meta}${desc}\n\x1b[2m\x1b[90m─────\x1b[0m\n\n`;
};

const SAFE_SCHEME = /^(https?:|mailto:)/i;
const TRAILING_PUNCT = /[.,;:!?]+$/;

/** Rewrite markdown-style `[text](url)` links into OSC 8 hyperlinks so the
 *  terminal renders them as clickable `text ↗`. Non-safe schemes stay literal. */
const linkifyMarkdown = (text: string): string =>
  text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, label: string, url: string) => {
    if (!SAFE_SCHEME.test(url)) return match;
    return hyperlink(url, label);
  });

/** Wrap bare `http(s)://…` URLs in OSC 8 so recruiters can tap them. The
 *  negative lookbehind skips URLs already inside an OSC 8 open sequence
 *  (e.g. produced by `linkifyMarkdown`). */
const linkifyBare = (text: string): string =>
  // Stop at whitespace, closing paren, or a backtick so URLs inside inline
  // code (`` `http://x` ``) don't swallow the closing fence.
  text.replace(/(?<!\x1b\]8;;)https?:\/\/[^\s)`]+/g, (match) => {
    const trailing = match.match(TRAILING_PUNCT);
    if (!trailing) return hyperlink(match);
    const url = match.slice(0, -trailing[0].length);
    return `${hyperlink(url)}${trailing[0]}`;
  });

export const linkifyBody = (text: string): string => linkifyBare(linkifyMarkdown(text));

/** Render a post into the content string a `cat <slug>.md` call would print.
 *  The permalink appears in both the header and the footer so it's still
 *  visible after scrolling past a long body. Body gets a markdown pass
 *  before linkification so headings / code / emphasis render with ANSI. */
export const renderPostForTerminal = (post: BlogPost): string => {
  const permalink = hyperlink(postPermalink(post.slug), 'read on the site');
  const footer = `\n\x1b[2m\x1b[90m─────\x1b[0m\n${permalink}\n`;
  const body = linkifyBody(renderMarkdown(post.body));
  return `${formatHeader(post)}${body}${footer}`;
};

/** Build the `blog/` subtree: one markdown file per post, keyed by slug. */
export const buildBlogSubtree = (posts: readonly BlogPost[]): Tree =>
  Object.fromEntries(
    posts.map((p) => [
      `${p.slug}.md`,
      { type: 'file', content: renderPostForTerminal(p) } satisfies TreeNode,
    ]),
  );

/** Shared, mutable `contents` object for `~/blog/`. tree.ts hands this
 *  reference to the terminal at mount; `populateBlogContents` fills it
 *  later from the async fetch without needing a controlled tree. */
export const blogContents: Tree = {};

/** Replace the entries of the shared `blogContents` with the given posts.
 *  Mutates in place so every holder of the same reference (the live tree
 *  state) sees the new files on the next command. */
export const populateBlogContents = (posts: readonly BlogPost[]): void => {
  Object.keys(blogContents).forEach(k => delete blogContents[k]);
  Object.assign(blogContents, buildBlogSubtree(posts));
};

/** Fetch posts from the public JSON endpoint. Resolves to an empty array on
 *  network or parse errors, so an offline session still gets a usable demo
 *  (just with an empty `~/blog/` directory). */
export const fetchPosts = async (url: string = POSTS_URL): Promise<BlogPost[]> => {
  try {
    const res = await fetch(url, { cache: 'default' });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data as BlogPost[];
  } catch {
    return [];
  }
};
