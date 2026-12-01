import type { Tree, TreeNode } from '../../terminal';

export type BlogPost = {
  slug: string;
  title: string;
  description: string;
  pubDate: string;
  body: string;
};

export const POSTS_URL = 'https://zavjs.github.io/posts.json';

const formatHeader = (post: BlogPost): string => {
  const date = post.pubDate.slice(0, 10);
  const banner = `\x1b[1m\x1b[44m\x1b[97m  ${post.title}  \x1b[0m`;
  const meta = `\x1b[2m\x1b[90m${date}\x1b[0m`;
  const desc = post.description
    ? `\n\x1b[2m\x1b[90m${post.description}\x1b[0m`
    : '';
  return `${banner}\n${meta}${desc}\n\x1b[2m\x1b[90m─────\x1b[0m\n\n`;
};

/** Render a post into the content string a `cat <slug>.md` call would print. */
export const renderPostForTerminal = (post: BlogPost): string =>
  `${formatHeader(post)}${post.body}\n`;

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
