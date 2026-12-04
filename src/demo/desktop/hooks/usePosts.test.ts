import { describe, it, expect } from 'vitest';
import { toMenuPosts } from './usePosts';
import type { BlogPost } from '../../heist/blog';

const post = (slug: string, pubDate: string, title: string): BlogPost => ({
  slug, pubDate, title, description: '', body: '',
});

describe('toMenuPosts', () => {
  it('sorts newest first by pubDate', () => {
    const list = toMenuPosts([
      post('old',    '2022-01-01', 'Old'),
      post('newer',  '2024-05-10', 'Newer'),
      post('newest', '2026-03-20', 'Newest'),
    ]);
    expect(list.map(p => p.title)).toEqual(['Newest', 'Newer', 'Old']);
  });

  it('strips backticks from titles', () => {
    const list = toMenuPosts([post('a', '2024-01-01', 'A guide to `Object.create`')]);
    expect(list[0].title).toBe('A guide to Object.create');
  });

  it('builds URL via the canonical post permalink', () => {
    const list = toMenuPosts([post('cool-slug', '2024-01-01', 'X')]);
    expect(list[0].url).toBe('https://zavjs.github.io/cool-slug/');
  });

  it('extracts the year from pubDate', () => {
    const list = toMenuPosts([post('a', '2025-06-01', 'A')]);
    expect(list[0].year).toBe('2025');
  });

  it('empty input → empty output', () => {
    expect(toMenuPosts([])).toEqual([]);
  });
});
