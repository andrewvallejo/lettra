import type { Node } from 'prosemirror-model';
import { schema } from './letter';

const LETTER = 'lettra:letter';
const UNREADABLE = 'lettra:unreadable';

// Private browsing can refuse storage. The letter still works until the tab closes.
const quietly = <T>(use: () => T) => {
	try {
		return use();
	} catch {
		return undefined;
	}
};

/**
 * Whether saving may replace what's stored. Not until that was opened here, or moved aside. Storage
 * can be full, or refuse to be read, and then there's still a letter in it.
 */
let canReplace = false;

/** The letters on offer in the dock, so Discard removes those and nothing saved since. */
let offered: string[] = [];

const parse = (saved: string) => {
	const doc = schema.nodeFromJSON(JSON.parse(saved));
	doc.check();
	return doc;
};

/** Move the stored letter somewhere the next edit can't overwrite it. Throws if that fails. */
const setAside = () => {
	const saved = localStorage.getItem(LETTER);
	if (saved) {
		const earlier = localStorage.getItem(UNREADABLE);
		localStorage.setItem(UNREADABLE, earlier ? `${earlier}\n${saved}` : saved);
		localStorage.removeItem(LETTER);
	}
	canReplace = true;
};

/** Save the letter, and say whether it worked. */
export const saveLetter = (doc: Node) =>
	!!quietly(() => {
		if (!canReplace) setAside();
		localStorage.setItem(LETTER, JSON.stringify(doc.toJSON()));
		return true;
	});

export const loadLetter = () => {
	const saved = quietly(() => localStorage.getItem(LETTER));
	if (saved === undefined) return;
	try {
		const doc = saved ? parse(saved) : undefined;
		canReplace = true;
		return doc;
	} catch {
		quietly(setAside);
	}
};

/** The stored letter, if it won't open and couldn't be moved aside. */
const readStuck = () => {
	const saved = canReplace ? null : localStorage.getItem(LETTER);
	return saved && !quietly(() => parse(saved)) ? saved : null;
};

const lettersIn = (saved: string | null) => saved?.split('\n').filter((letter) => letter) ?? [];

type SavedLine = { content?: { text?: string }[] };

/** The words of any letters that wouldn't open, or whatever was saved if even those can't be read. */
export const loadUnreadable = () => {
	quietly(() => {
		offered = [localStorage.getItem(UNREADABLE), readStuck()].flatMap(lettersIn);
	});
	const letters = offered.map((letter) => {
		const text = quietly(() =>
			(JSON.parse(letter).content as SavedLine[])
				.map(({ content = [] }) => content.map(({ text = '' }) => text).join(''))
				.join('\n')
		);
		return text?.trim() ? text : letter;
	});
	return letters.join('\n\n');
};

export const discardUnreadable = () =>
	quietly(() => {
		const isOffered = (letter: string) => offered.includes(letter);
		const stuck = lettersIn(readStuck());
		if (stuck.length && stuck.every(isOffered)) localStorage.removeItem(LETTER);
		const newer = lettersIn(localStorage.getItem(UNREADABLE)).filter((it) => !isOffered(it));
		if (newer.length) localStorage.setItem(UNREADABLE, newer.join('\n'));
		else localStorage.removeItem(UNREADABLE);
	});
