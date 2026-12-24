import type { Node } from 'prosemirror-model';
import { isBlank, schema } from './letter';

const LETTER = 'lettra:letter';
const SET_ASIDE = 'lettra:unreadable';

// Private browsing can refuse storage. The letter still works until the tab closes.
const quietly = <T>(use: () => T) => {
	try {
		return use();
	} catch {
		return undefined;
	}
};

/**
 * What this tab last opened or saved. Anything else that turns up in storage is a letter this tab
 * hasn't seen: one that wouldn't open, one that couldn't be read, or one from another tab.
 */
let known: string | null | undefined;

/** The letters on offer in the dock, so Discard removes those and nothing saved since. */
let offered: string[] = [];

const parse = (saved: string) => {
	const doc = schema.nodeFromJSON(JSON.parse(saved));
	doc.check();
	return doc;
};

const opens = (saved: string) => !!quietly(() => parse(saved));

const lettersIn = (saved: string | null) => saved?.split('\n').filter((letter) => letter) ?? [];

/** Move the stored letter somewhere the next save can't overwrite it. Throws if that fails. */
const setAside = () => {
	const saved = localStorage.getItem(LETTER);
	const doc = saved && quietly(() => parse(saved));
	if (saved && !(doc && isBlank(doc))) {
		const earlier = localStorage.getItem(SET_ASIDE);
		localStorage.setItem(SET_ASIDE, earlier ? `${earlier}\n${saved}` : saved);
	}
	localStorage.removeItem(LETTER);
	known = null;
};

/** Drop some of the letters that were set aside, and keep the rest. */
const forget = (letters: string[]) => {
	const rest = lettersIn(localStorage.getItem(SET_ASIDE)).filter((it) => !letters.includes(it));
	if (rest.length) localStorage.setItem(SET_ASIDE, rest.join('\n'));
	else localStorage.removeItem(SET_ASIDE);
};

/** Save the letter, and say whether it worked. */
export const saveLetter = (doc: Node) =>
	!!quietly(() => {
		const letter = JSON.stringify(doc.toJSON());
		const last = known;
		const isExpected = localStorage.getItem(LETTER) === last;
		if (!isExpected) setAside();
		localStorage.setItem(LETTER, letter);
		known = letter;
		// The other tab set this tab's last save aside too, and that's out of date now
		if (!isExpected && last) forget([last]);
		return true;
	});

export const loadLetter = () => {
	const saved = quietly(() => localStorage.getItem(LETTER));
	if (saved === undefined) return;
	try {
		const doc = saved ? parse(saved) : undefined;
		known = saved;
		return doc;
	} catch {
		quietly(setAside);
	}
};

/** The stored letter, if it won't open and couldn't be set aside. */
const readStuck = () => {
	const saved = localStorage.getItem(LETTER);
	return saved && saved !== known && !opens(saved) ? saved : null;
};

type SavedLine = { content?: { text?: string }[] };

/** The words of the letters that were set aside, or whatever was saved if even those can't be read. */
export const loadSetAside = () => {
	quietly(() => {
		offered = [localStorage.getItem(SET_ASIDE), readStuck()].flatMap(lettersIn);
	});
	const letters = offered.map((letter) => {
		const text = quietly(() =>
			(JSON.parse(letter).content as SavedLine[])
				.map(({ content = [] }) => content.map(({ text = '' }) => text).join(''))
				.join('\n')
		);
		return text?.trim() ? text : letter;
	});
	return { text: letters.join('\n\n'), opens: offered.every(opens) };
};

export const discardSetAside = () =>
	quietly(() => {
		const stuck = lettersIn(readStuck());
		if (stuck.length && stuck.every((it) => offered.includes(it))) localStorage.removeItem(LETTER);
		forget(offered);
	});
