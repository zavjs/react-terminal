// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { StrictMode } from 'react';
import { render, act, fireEvent } from '@testing-library/react';
import Terminal from './index';
import type { Program } from './types';

const flush = (ms = 20) =>
  act(async () => { await new Promise(r => setTimeout(r, ms)); });

describe('login banner (motd)', () => {
  it('shell session shows the default banner', async () => {
    const { container, unmount } = render(<Terminal />);
    await flush();
    expect(container.textContent).toContain('Last Login:');
    expect(container.textContent).toContain('Press `help` to see available commands');
    unmount();
  });

  it('a tab that autostarts a program shows no banner', async () => {
    const prog: Program = {
      name: 'p', async run(ctx) { while (!ctx.signal.aborted) await ctx.prompt(); },
    };
    const { container, unmount } = render(
      <Terminal tabs={[{ label: 'COMMS', program: prog }]} />
    );
    await flush();
    expect(container.textContent).not.toContain('Last Login:');
    expect(container.textContent).not.toContain('Press `help`');
    unmount();
  });

  it('motd=false suppresses the banner', async () => {
    const { container, unmount } = render(<Terminal motd={false} />);
    await flush();
    expect(container.textContent).not.toContain('Last Login:');
    expect(container.textContent).not.toContain('Press `help`');
    unmount();
  });

  it('motd string is printed as-is', async () => {
    const { container, unmount } = render(<Terminal motd={'greetings traveler'} />);
    await flush();
    expect(container.textContent).toContain('greetings traveler');
    expect(container.textContent).not.toContain('Last Login:');
    unmount();
  });

  it('motd function receives lastLogin', async () => {
    let seen: { lastLogin: string } | null = null;
    const { unmount } = render(
      <Terminal motd={(info) => { seen = info; return `boot @ ${info.lastLogin}`; }} />
    );
    await flush();
    expect(seen).not.toBeNull();
    expect(typeof seen!.lastLogin).toBe('string');
    expect(seen!.lastLogin.length).toBeGreaterThan(0);
    unmount();
  });

  it('clear command removes the banner', async () => {
    const { container, unmount } = render(<Terminal />);
    await flush();
    expect(container.textContent).toContain('Last Login:');

    const editable = container.querySelector('[contenteditable="true"]') as HTMLElement;
    expect(editable).not.toBeNull();
    editable.textContent = 'clear';
    fireEvent.input(editable);
    fireEvent.keyDown(editable, { key: 'Enter' });
    await flush();

    expect(container.textContent).not.toContain('Last Login:');
    expect(container.textContent).not.toContain('Press `help`');
    unmount();
  });

  it('StrictMode does not print the banner twice', async () => {
    const { container, unmount } = render(
      <StrictMode>
        <Terminal />
      </StrictMode>
    );
    await flush();
    const matches = container.textContent?.match(/Last Login:/g) ?? [];
    expect(matches.length).toBe(1);
    unmount();
  });
});
