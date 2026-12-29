import type { Mention } from './models';

type Selection = { start: number; end: number };

function shiftRanges(mentions: Mention[], start: number, end: number, change: number) {
  return mentions.flatMap(mention => {
    if (mention.start + mention.label.length <= start) return [mention];
    if (mention.start >= end) return [{ ...mention, start: mention.start + change }];
    return [];
  });
}

// A selected span disambiguates edits when two adjacent mentions have identical display text.
export function updateMentions(before: string, after: string, mentions: Mention[], selection?: Selection) {
  if (before === after) return mentions;
  const change = after.length - before.length;
  if (selection && selection.end > selection.start &&
    selection.end - selection.start + change >= 0 &&
    after.startsWith(before.slice(0, selection.start)) && after.endsWith(before.slice(selection.end))) {
    return shiftRanges(mentions, selection.start, selection.end, change);
  }
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = before.length;
  let nextEnd = after.length;
  while (end > start && nextEnd > start && before[end - 1] === after[nextEnd - 1]) {
    end--;
    nextEnd--;
  }
  return shiftRanges(mentions, start, end, change);
}
