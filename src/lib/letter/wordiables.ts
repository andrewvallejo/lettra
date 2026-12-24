import type { Node } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';
import { schema } from './letter';

export type Place = { from: number; to: number };

export type Wordiable = { id: number; text: string; was: string[]; places: Place[] };

/** `value` is the earlier value it mentions, which can be shorter than the text: "Box" in "Boxes". */
export type Leftover = Place & { text: string; value: string; wordiable: Wordiable };

const { wordiable: mark } = schema.marks;

const isWordChar = (char: string | undefined) => !!char && /[\p{L}\p{N}]/u.test(char);

/** Every linked word in the order it first appears. */
export const wordiablesIn = (doc: Node): Wordiable[] => {
	const found = new Map<number, Wordiable>();
	doc.descendants((node, pos) => {
		const link = mark.isInSet(node.marks);
		if (!link || !node.text) return;
		const place = { from: pos, to: pos + node.nodeSize };
		const { id, was } = link.attrs;
		const known = found.get(id);
		if (known) known.places.push(place);
		else found.set(id, { id, was, text: node.text, places: [place] });
	});
	return [...found.values()];
};

const LETTER = '[\\p{L}\\p{M}\\p{N}]';

const isShortName = (text: string) => text.length < 4 && /\p{Lu}/u.test(text);

/** Plurals that change more than a final "s": "boxes" and "companies". */
const withPlural = (text: string) => {
	if (/[^aeiou]y$/i.test(text)) return `(?:${text}|${text.slice(0, -1)}ies)`;
	return /(?:[osxz]|[cs]h)$/i.test(text) ? `${text}(?:es)?` : text;
};

/**
 * Every whole-word mention of some text. `loose` ignores case and allows a plural, so "doctors"
 * still mentions "Doctor". Short names keep their case, so "it" doesn't mention "IT".
 */
export const findText = (doc: Node, text: string, loose = false): Place[] => {
	const escaped = text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
	const end = loose ? `(?=s?(?!${LETTER}))` : `(?!${LETTER})`;
	const flags = loose && !isShortName(text) ? 'giu' : 'gu';
	const word = loose ? withPlural(escaped) : escaped;
	const mention = new RegExp(`(?<!${LETTER})${word}${end}`, flags);

	const places: Place[] = [];
	doc.forEach((line, offset) => {
		for (const { 0: found, index } of line.textContent.matchAll(mention)) {
			const from = offset + 1 + index;
			places.push({ from, to: from + found.length });
		}
	});
	return places;
};

/** Mentions of some text that aren't linked yet. */
export const findPlain = (doc: Node, text: string, loose = false) =>
	findText(doc, text, loose).filter(({ from, to }) => !doc.rangeHasMark(from, to, mark));

/** Whether there's a letter right before a place, and right after it. */
export const lettersBeside = (doc: Node, { from, to }: Place) => {
	const { parent, parentOffset } = doc.resolve(from);
	const line = parent.textContent;
	return {
		before: new RegExp(`${LETTER}$`, 'u').test(line.slice(0, parentOffset)),
		after: new RegExp(`^${LETTER}`, 'u').test(line.slice(parentOffset + to - from))
	};
};

export const overlaps = (a: Place, b: Place) => a.from < b.to && a.to > b.from;

/** Settle overlapping matches in favour of the longest. */
export const longestOf = <T extends Place>(matches: T[]) => {
	const kept: T[] = [];
	for (const match of [...matches].sort((a, b) => b.to - b.from - (a.to - a.from))) {
		if (!kept.some((other) => overlaps(match, other))) kept.push(match);
	}
	return kept;
};

/** The word or phrase a tap or selection points at, if it can be linked. */
export const pickFrom = ({ doc, selection }: EditorState): (Place & { text: string }) | null => {
	const { $from, $to } = selection;
	if (!$from.sameParent($to)) return null;
	const line = $from.parent.textContent;
	let start = $from.parentOffset;
	let end = $to.parentOffset;
	if (selection.empty) {
		const inWord = (at: number) =>
			isWordChar(line[at]) ||
			(line[at] === '-' && isWordChar(line[at - 1]) && isWordChar(line[at + 1]));
		while (inWord(start - 1)) start--;
		while (inWord(end)) end++;
	} else {
		while (start < end && line[start] === ' ') start++;
		while (end > start && line[end - 1] === ' ') end--;
	}
	const text = line.slice(start, end);
	if (text.length > 60 || !/[\p{L}\p{N}]/u.test(text)) return null;
	const place = { from: $from.start() + start, to: $from.start() + end };
	return doc.rangeHasMark(place.from, place.to, mark) ? null : { ...place, text };
};

/** Write one value into every place of a wordiable. */
export const fill = (
	state: EditorState,
	places: Place[],
	{ id, was, text }: Omit<Wordiable, 'places'>
): Transaction => {
	const { tr } = state;
	const linked = schema.text(text, [mark.create({ id, was })]);
	for (const { from, to } of [...places].reverse()) tr.replaceWith(from, to, linked);
	return tr.setMeta('fill', true);
};

export const nextId = (wordiables: Wordiable[]) => {
	const used = new Set(wordiables.map(({ id }) => id));
	let id = 0;
	while (used.has(id)) id++;
	return id;
};

const wordsIn = (text: string): string[] => text.match(/[\p{L}\p{N}](?:\S*[\p{L}\p{N}])?/gu) ?? [];

const smallWords = /^(an|and|at|by|co|dr|for|in|inc|ltd|mr|mrs|ms|new|of|on|or|st|the|to)$/i;

/** "Acme", "Sam" and "IBM" are worth looking for on their own. "The" and "of" aren't. */
const isName = (word: string) =>
	/^(\p{Lu}[\p{L}\p{N}]|\p{N}+\p{Lu})/u.test(word) && !smallWords.test(word);

/** Earlier values worth looking for: the whole phrase, and any name in it that the new one drops. */
export const remember = (was: string[], old: string, text: string) => {
	const now = text.toLowerCase();
	const kept = wordsIn(now);
	const dropped = wordsIn(old).filter((word) => isName(word) && !kept.includes(word.toLowerCase()));
	return [...new Set([...was, old, ...dropped])].filter((value) => value.toLowerCase() !== now);
};

/** Mentions of an earlier value that a swap left behind. */
export const leftoversIn = (doc: Node, wordiables: Wordiable[]): Leftover[] => {
	const mentions = wordiables.flatMap((wordiable) =>
		wordiable.was.flatMap((value) =>
			findPlain(doc, value, true).map((place) => ({
				...place,
				text: doc.textBetween(place.from, place.to),
				value,
				wordiable
			}))
		)
	);
	return longestOf(mentions).sort((a, b) => a.from - b.from);
};
