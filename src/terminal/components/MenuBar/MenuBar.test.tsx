// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { MenuBar } from './MenuBar';

describe('MenuBar', () => {
  it('renders the macOS-style bar options', () => {
    const { container } = render(<MenuBar hasSettings={false} onOpenSettings={() => {}} />);
    expect(container.querySelectorAll('span').length).toBe(3);
  });

  it('hides the settings button when hasSettings is false', () => {
    const { container } = render(<MenuBar hasSettings={false} onOpenSettings={() => {}} />);
    expect(container.querySelector('button')).toBeNull();
  });

  it('shows the settings button when hasSettings is true', () => {
    const { container } = render(<MenuBar hasSettings={true} onOpenSettings={() => {}} />);
    expect(container.querySelector('button[title^="Settings"]')).not.toBeNull();
  });

  it('calls onOpenSettings when the gear button is clicked', () => {
    const onOpen = vi.fn();
    const { container } = render(<MenuBar hasSettings={true} onOpenSettings={onOpen} />);
    fireEvent.click(container.querySelector('button')!);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
