import { describe, it, expect } from 'vitest';
import '../../app/strings.js';
import { shortTitle, SHORT_TITLE_MAX } from '../../app/utils/short-title.js';

describe('shortTitle', () => {
  it('leaves a title that already fits untouched', () => {
    expect(shortTitle('Run a marathon')).toBe('Run a marathon');
  });

  it('leaves a title of exactly the maximum length untouched', () => {
    const exact = 'x'.repeat(SHORT_TITLE_MAX);
    expect(shortTitle(exact)).toBe(exact);
  });

  it('keeps the head and the tail of a longer title', () => {
    expect(shortTitle('Read twenty-four books this year'))
      .toBe('Read twenty-four…year');
  });

  it('never returns more than SHORT_TITLE_MAX characters', () => {
    const out = shortTitle('a'.repeat(500));
    expect(out.length).toBe(SHORT_TITLE_MAX);
  });

  // Two goals that differ only in their last word are the case head-only
  // truncation would render identical — the whole reason for keeping a tail.
  it('distinguishes titles that differ only at the end', () => {
    const a = shortTitle('Ship the redesign this quarter');
    const b = shortTitle('Ship the redesign this year');
    expect(a).not.toBe(b);
  });

  it('collapses internal whitespace so the toast cannot break mid-title', () => {
    expect(shortTitle('Learn\n  Spanish')).toBe('Learn Spanish');
  });

  it('does not leave a space stranded against the ellipsis', () => {
    expect(shortTitle('Call the plumber about the sink')).toBe('Call the plumber…sink');
    expect(shortTitle('Abcdefghijklmno pqrstuvwxyz')).toBe('Abcdefghijklmno…wxyz');
  });

  it('falls back to a placeholder for a blank or missing title', () => {
    expect(shortTitle('')).toBe('Untitled');
    expect(shortTitle('   ')).toBe('Untitled');
    expect(shortTitle(undefined)).toBe('Untitled');
    expect(shortTitle(null)).toBe('Untitled');
  });
});
