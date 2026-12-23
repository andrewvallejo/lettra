import type { Node } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';
import { schema } from './letter';

export type Place = { from: number; to: number };

export type Wordiable = { id: number; text: string; was: string[]; places: Place[] };

export type Leftover = Place & { text: string; wordiable: Wordiable };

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

/** Unlinked mentions of some text. Whole words with the same case, unless `loose`. */
export const findPlain = (doc: Node, text: string, loose = false): Place[] => {
	const places: Place[] = [];
	const needle = loose ? text.toLowerCase() : text;
	doc.forEach((line, offset) => {
		const content = loose ? line.textContent.toLowerCase() : line.textContent;
		let at = content.indexOf(needle);
		for (; at !== -1; at = content.indexOf(needle, at + needle.length)) {
			const end = at + needle.length;
			if (!loose && (isWordChar(content[at - 1]) || isWordChar(content[end]))) continue;
			const place = { from: offset + 1 + at, to: offset + 1 + end };
			if (!doc.rangeHasMark(place.from, place.to, mark)) places.push(place);
		}
	});
	return places;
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

/** Earlier values worth looking for: the whole phrase, and any name inside it. */
export const remember = (was: string[], old: string, text: string) => {
	const names = old.split(/\s+/).filter((word) => /^\p{Lu}[\p{L}\p{N}]{3,}/u.test(word));
	const now = text.toLowerCase();
	return [...new Set([...was, old, ...names])].filter(
		(value) => !now.includes(value.toLowerCase())
	);
};

/** Mentions of an earlier value that a swap left behind. */
export const leftoversIn = (doc: Node, wordiables: Wordiable[]): Leftover[] => {
	const leftovers: Leftover[] = [];
	for (const wordiable of wordiables) {
		for (const value of wordiable.was) {
			for (const place of findPlain(doc, value, true)) {
				if (leftovers.some(({ from, to }) => place.from < to && place.to > from)) continue;
				leftovers.push({ ...place, text: doc.textBetween(place.from, place.to), wordiable });
			}
		}
	}
	return leftovers.sort((a, b) => a.from - b.from);
};
