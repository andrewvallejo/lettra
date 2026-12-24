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

/** A letter that wouldn't open and couldn't be moved either, because storage is full. */
let stuck: string | undefined;

/** Save the letter, and say whether it worked. Never over a letter that still has to be moved. */
export const saveLetter = (doc: Node) => {
	if (stuck && !setAside(stuck)) return false;
	stuck = undefined;
	return !!quietly(() => {
		localStorage.setItem(LETTER, JSON.stringify(doc.toJSON()));
		return true;
	});
};

export const loadLetter = () => {
	const saved = quietly(() => localStorage.getItem(LETTER));
	if (!saved) return;
	try {
		const doc = schema.nodeFromJSON(JSON.parse(saved));
		doc.check();
		return doc;
	} catch {
		if (!setAside(saved)) stuck = saved;
	}
};

/** Keep a letter that won't open somewhere the next edit can't overwrite it. */
const setAside = (saved: string) =>
	quietly(() => {
		const earlier = localStorage.getItem(UNREADABLE);
		localStorage.setItem(UNREADABLE, earlier ? `${earlier}\n${saved}` : saved);
		localStorage.removeItem(LETTER);
		return true;
	});

type SavedLine = { content?: { text?: string }[] };

/** The words of any letters that wouldn't open, or whatever was saved if even those can't be read. */
export const loadUnreadable = () => {
	const moved = quietly(() => localStorage.getItem(UNREADABLE));
	const saved = [moved, stuck].filter((letter) => letter).join('\n');
	if (!saved) return '';
	const letters = saved.split('\n').map((letter) => {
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
		localStorage.removeItem(UNREADABLE);
		if (stuck) localStorage.removeItem(LETTER);
		stuck = undefined;
	});
