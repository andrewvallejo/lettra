import { isHistoryTransaction } from 'prosemirror-history';
import { Plugin, type Transaction } from 'prosemirror-state';
import { schema } from './letter';
import {
	findText,
	lettersBeside,
	longestOf,
	overlaps,
	wordiablesIn,
	type Place
} from './wordiables';

const changedPlaces = (transactions: readonly Transaction[]) => {
	let places: Place[] = [];
	for (const { mapping } of transactions) {
		for (const map of mapping.maps) {
			places = places.map(({ from, to }) => ({ from: map.map(from, -1), to: map.map(to, 1) }));
			map.forEach((_oldFrom, _oldTo, from, to) => places.push({ from, to }));
		}
	}
	return places;
};

/** Keeps every copy of a linked word the same while the letter is typed in. */
export const keepLinks = () =>
	new Plugin({
		appendTransaction(transactions, old, { doc, tr, selection }) {
			if (!transactions.some(({ docChanged }) => docChanged)) return null;
			if (transactions.some((t) => t.getMeta('fill') || isHistoryTransaction(t))) return null;

			const { wordiable: mark } = schema.marks;
			const before = new Map(wordiablesIn(old.doc).map((wordiable) => [wordiable.id, wordiable]));
			const wordiables = wordiablesIn(doc).filter(({ id }) => before.has(id));
			const copies = wordiables.flatMap(({ places }) => places);
			const changed = changedPlaces(transactions);
			const joining: (Place & { id: number; was: string[] })[] = [];

			for (const { id, was, places } of wordiables) {
				const { text, places: earlier } = before.get(id)!;
				const isSame = ({ from, to }: Place) => doc.textBetween(from, to) === text;
				// Deleting the space in "Acme team" leaves a copy inside another word. Letters typed
				// against a copy don't count, since they may be the start of the next word.
				const isJoined = (place: Place) => {
					const { before, after } = lettersBeside(doc, place);
					return changed.some(
						({ from, to }) => (before && from === place.from) || (after && to === place.to)
					);
				};

				// A copy edited by hand goes back to plain text instead of drifting from the rest. A word's
				// only copy can take on a new value, as long as it's still in one piece.
				const isReworded = earlier.length === 1 && places.length === 1 && !isSame(places[0]);
				for (const place of places) {
					if (isJoined(place) || (!isSame(place) && !isReworded))
						tr.removeMark(place.from, place.to, mark);
				}
				if (isReworded) continue;

				// A linked word typed or pasted again joins its group once it's finished
				for (const place of findText(doc, text)) {
					const isNew = changed.some(({ from, to }) => place.from <= to && place.to >= from);
					const splitsCopy = copies.some(
						(copy) => overlaps(copy, place) && (copy.from < place.from || copy.to > place.to)
					);
					if (isNew && !splitsCopy && selection.head !== place.to)
						joining.push({ ...place, id, was });
				}
			}
			for (const { from, to, id, was } of longestOf(joining)) {
				tr.addMark(from, to, mark.create({ id, was }));
			}
			return tr.docChanged ? tr : null;
		}
	});
