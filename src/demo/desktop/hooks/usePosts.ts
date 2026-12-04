import { useEffect, useState } from 'react';
import type { MenuPost } from '../data/menus';
import { fetchPosts, postPermalink, type BlogPost } from '../../heist/blog';

const stripBackticks = (text: string): string => text.replace(/`/g, '');

const yearOf = (pubDate: string): string => pubDate.slice(0, 4);

/** Pure. Blog posts → menu posts: newest first, backticks stripped from
 *  titles, URL from the canonical `postPermalink`, year from `pubDate`. */
export const toMenuPosts = (posts: readonly BlogPost[]): MenuPost[] =>
  [...posts]
    .sort((a, b) => (a.pubDate < b.pubDate ? 1 : a.pubDate > b.pubDate ? -1 : 0))
    .map(p => ({
      title: stripBackticks(p.title),
      url: postPermalink(p.slug),
      year: yearOf(p.pubDate),
    }));

/** Fetches posts once on mount. Returns `[]` on error or during the first
 *  frame, which is fine — the Writing menu falls back to "All Posts…" alone. */
export const usePosts = (): MenuPost[] => {
  const [posts, setPosts] = useState<MenuPost[]>([]);
  useEffect(() => {
    let alive = true;
    fetchPosts().then(list => {
      if (alive) setPosts(toMenuPosts(list));
    });
    return () => { alive = false; };
  }, []);
  return posts;
};
