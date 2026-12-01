import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  buildBlogSubtree,
  renderPostForTerminal,
  populateBlogContents,
  blogContents,
  fetchPosts,
  type BlogPost,
} from './blog';
import { isDir } from '../../terminal';

const post = (overrides: Partial<BlogPost> = {}): BlogPost => ({
  slug: 'hello-world',
  title: 'Hello World',
  description: 'A first post.',
  pubDate: '2026-01-01T00:00:00.000Z',
  body: 'Body goes here.',
  ...overrides,
});

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');

describe('renderPostForTerminal', () => {
  it('prefixes the body with a title banner, date and description, then separator', () => {
    const out = renderPostForTerminal(post());
    const plain = stripAnsi(out);
    expect(plain).toContain('  Hello World  ');
    expect(plain).toContain('2026-01-01');
    expect(plain).toContain('A first post.');
    expect(plain).toContain('─────');
    expect(plain).toContain('Body goes here.');
  });

  it('omits the description line when empty', () => {
    const out = renderPostForTerminal(post({ description: '' }));
    const plain = stripAnsi(out);
    expect(plain.split('\n').slice(0, 3).join('\n')).not.toContain('A first post.');
  });
});

describe('buildBlogSubtree', () => {
  it('maps each post to a `<slug>.md` file node keyed by slug', () => {
    const subtree = buildBlogSubtree([post(), post({ slug: 'another' })]);
    expect(Object.keys(subtree)).toEqual(['hello-world.md', 'another.md']);
    const node = subtree['hello-world.md'];
    expect(node.type).toBe('file');
    expect(isDir(node)).toBe(false);
  });

  it('empty input yields an empty subtree', () => {
    expect(buildBlogSubtree([])).toEqual({});
  });
});

describe('populateBlogContents (shared reference mutation)', () => {
  afterEach(() => {
    Object.keys(blogContents).forEach(k => delete blogContents[k]);
  });

  it('fills the shared `blogContents` without replacing the reference', () => {
    const before = blogContents;
    populateBlogContents([post(), post({ slug: 'two' })]);
    const after = blogContents;
    expect(after).toBe(before); // same reference
    expect(Object.keys(after)).toEqual(['hello-world.md', 'two.md']);
  });

  it('replaces previous entries on subsequent calls', () => {
    populateBlogContents([post()]);
    populateBlogContents([post({ slug: 'two' }), post({ slug: 'three' })]);
    expect(Object.keys(blogContents)).toEqual(['two.md', 'three.md']);
  });

  it('empty input clears any previously loaded posts', () => {
    populateBlogContents([post()]);
    populateBlogContents([]);
    expect(Object.keys(blogContents)).toEqual([]);
  });
});

describe('fetchPosts', () => {
  const stubFetch = (impl: () => Promise<Response> | Response | PromiseLike<Response>) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(impl() as Response)));
  };

  afterEach(() => { vi.unstubAllGlobals(); });

  it('returns the parsed JSON array on a 200 response', async () => {
    const list = [post(), post({ slug: 'two' })];
    stubFetch(() => new Response(JSON.stringify(list), { status: 200 }));
    const out = await fetchPosts('https://example.test/posts.json');
    expect(out).toEqual(list);
  });

  it('resolves to an empty array on a non-ok response', async () => {
    stubFetch(() => new Response('', { status: 500 }));
    const out = await fetchPosts('https://example.test/posts.json');
    expect(out).toEqual([]);
  });

  it('resolves to an empty array when the body is not a JSON array', async () => {
    stubFetch(() => new Response(JSON.stringify({ not: 'an array' }), { status: 200 }));
    const out = await fetchPosts('https://example.test/posts.json');
    expect(out).toEqual([]);
  });

  it('resolves to an empty array on a network error', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('boom'))));
    const out = await fetchPosts('https://example.test/posts.json');
    expect(out).toEqual([]);
  });
});
