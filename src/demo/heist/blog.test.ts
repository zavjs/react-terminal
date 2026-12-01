import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  buildBlogSubtree,
  renderPostForTerminal,
  populateBlogContents,
  blogContents,
  fetchPosts,
  linkifyBody,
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
  it('prefixes the body with a title banner, date, permalink and description, then separator', () => {
    const out = renderPostForTerminal(post());
    const plain = stripAnsi(out);
    expect(plain).toContain('  Hello World  ');
    expect(plain).toContain('2026-01-01');
    expect(plain).toContain('read on the site');
    expect(plain).toContain('A first post.');
    expect(plain).toContain('─────');
    expect(plain).toContain('Body goes here.');
  });

  it('wraps the "read on the site" link as OSC 8 pointing at the slug permalink', () => {
    const out = renderPostForTerminal(post());
    expect(out).toContain('\x1b]8;;https://zavjs.github.io/hello-world/\x07read on the site\x1b]8;;\x07');
  });

  it('appends the same permalink at the footer (visible after scrolling past the body)', () => {
    const out = renderPostForTerminal(post());
    const matches = out.match(/\x1b\]8;;https:\/\/zavjs\.github\.io\/hello-world\/\x07read on the site\x1b\]8;;\x07/g) ?? [];
    expect(matches.length).toBe(2);
    // The footer link lives after the body text, below a dim separator.
    const bodyIdx = out.indexOf('Body goes here.');
    const secondLinkIdx = out.lastIndexOf('\x1b]8;;https://zavjs.github.io/hello-world/\x07');
    expect(secondLinkIdx).toBeGreaterThan(bodyIdx);
  });

  it('still shows the permalink when the body is empty', () => {
    const out = renderPostForTerminal(post({ body: '' }));
    expect(out).toContain('read on the site');
    expect(out).toContain('\x1b]8;;https://zavjs.github.io/hello-world/\x07');
  });

  it('omits the description line when empty', () => {
    const out = renderPostForTerminal(post({ description: '' }));
    const plain = stripAnsi(out);
    expect(plain).not.toContain('A first post.');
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

describe('linkifyBody', () => {
  it('rewrites a markdown link into an OSC 8 wrapper, keeping the display text', () => {
    const out = linkifyBody('see the [repo](https://example.com/repo) for details');
    expect(out).toContain('\x1b]8;;https://example.com/repo\x07repo\x1b]8;;\x07');
    expect(out).not.toContain('](https://example.com/repo)');
  });

  it('wraps bare https URLs', () => {
    const out = linkifyBody('visit https://example.com for more');
    expect(out).toContain('\x1b]8;;https://example.com\x07https://example.com\x1b]8;;\x07');
  });

  it('strips trailing punctuation from the URL but keeps it in the output', () => {
    const out = linkifyBody('see https://example.com/foo.');
    expect(out).toContain('\x1b]8;;https://example.com/foo\x07https://example.com/foo\x1b]8;;\x07.');
  });

  it('does not double-wrap a URL that already came from a markdown link', () => {
    const out = linkifyBody('open [example](https://example.com)');
    // The inner URL after a markdown link must not get its own OSC 8 wrapper.
    const matches = out.match(/\x1b\]8;;https:\/\/example\.com\x07/g) ?? [];
    expect(matches.length).toBe(1);
  });

  it('leaves unsafe schemes alone', () => {
    const out = linkifyBody('click [here](javascript:alert(1))');
    expect(out).toBe('click [here](javascript:alert(1))');
  });

  it('`cat <slug>.md` output surfaces markdown links as OSC 8', () => {
    const post: BlogPost = {
      slug: 'x', title: 'X', description: '', pubDate: '2026-01-01T00:00:00.000Z',
      body: 'see the [source](https://example.com/src).',
    };
    expect(renderPostForTerminal(post))
      .toContain('\x1b]8;;https://example.com/src\x07source\x1b]8;;\x07');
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
