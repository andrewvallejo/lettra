import { isHistoryTransaction } from 'prosemirror-history';
import { Plugin, type Transaction } from 'prosemirror-state';
import { schema } from './letter';
import { findPlain, wordiablesIn, type Place } from './wordiables';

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
		appendTransaction(transactions, before, { doc, tr, selection }) {
			if (!transactions.some(({ docChanged }) => docChanged)) return null;
			if (transactions.some((t) => t.getMeta('fill') || isHistoryTransaction(t))) return null;

			const { wordiable: mark } = schema.marks;
			const values = new Map(wordiablesIn(before.doc).map(({ id, text }) => [id, text]));
			const changed = changedPlaces(transactions);

			for (const { id, was, places } of wordiablesIn(doc)) {
				const value = values.get(id);
				if (!value) continue;
				const same = places.filter(({ from, to }) => doc.textBetween(from, to) === value);

				// A copy edited by hand goes back to plain text instead of drifting from the rest
				if (same.length) {
					for (const place of places) {
						if (!same.includes(place)) tr.removeMark(place.from, place.to, mark);
					}
				}

				// A linked word typed or pasted again joins its group once it's finished
				for (const { from, to } of findPlain(doc, value)) {
					const isNew = changed.some((place) => from <= place.to && to >= place.from);
					if (isNew && selection.head !== to) tr.addMark(from, to, mark.create({ id, was }));
				}
			}
			return tr.docChanged ? tr : null;
		}
	});
