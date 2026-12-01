// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { NumberInput } from './NumberInput';

describe('NumberInput', () => {
  it('allows the draft to be empty while editing without snapping value to 0', () => {
    const onCommit = vi.fn();
    const { container } = render(<NumberInput value={24} min={8} max={32} onCommit={onCommit} />);
    const input = container.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('24');

    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('reverts the draft to the current value on blur if left empty', () => {
    const onCommit = vi.fn();
    const { container } = render(<NumberInput value={16} min={8} max={32} onCommit={onCommit} />);
    const input = container.querySelector('input') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(input.value).toBe('16');
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('commits a valid draft on blur', () => {
    const onCommit = vi.fn();
    const { container } = render(<NumberInput value={16} min={8} max={32} onCommit={onCommit} />);
    const input = container.querySelector('input') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '20' } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith(20);
  });

  it('clamps the committed value into [min, max]', () => {
    const onCommit = vi.fn();
    const { container } = render(<NumberInput value={16} min={8} max={32} onCommit={onCommit} />);
    const input = container.querySelector('input') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '99' } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith(32);

    fireEvent.change(input, { target: { value: '1' } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenLastCalledWith(8);
  });

  it('commits on Enter and blurs the input', () => {
    const onCommit = vi.fn();
    const { container } = render(<NumberInput value={16} min={8} max={32} onCommit={onCommit} />);
    const input = container.querySelector('input') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '22' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledWith(22);
  });

  it('does not re-commit when the parsed value equals the current value', () => {
    const onCommit = vi.fn();
    const { container } = render(<NumberInput value={16} min={8} max={32} onCommit={onCommit} />);
    const input = container.querySelector('input') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '16' } });
    fireEvent.blur(input);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('syncs the draft when `value` changes from outside', () => {
    const { container, rerender } = render(<NumberInput value={16} min={8} max={32} onCommit={() => {}} />);
    const input = container.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('16');
    rerender(<NumberInput value={20} min={8} max={32} onCommit={() => {}} />);
    expect(input.value).toBe('20');
  });
});
