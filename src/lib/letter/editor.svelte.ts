import { baseKeymap } from 'prosemirror-commands';
import { closeHistory, history, redo, undo, undoDepth } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import { EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, EditorView } from 'prosemirror-view';
import { flushSync } from 'svelte';
import { keepLinks } from './keepLinks';
import { inkOf, isBlank, schema, toSlice, toText } from './letter';
import { discardSetAside, loadLetter, loadSetAside, saveLetter } from './storage';
import {
	fill,
	findPlain,
	leftoversIn,
	nextId,
	pickFrom,
	remember,
	wordiablesIn,
	type Leftover,
	type Place,
	type Wordiable
} from './wordiables';

/** One rename from open to Done. Previews always start from `opening`, so it undoes in one step. */
type Swap = Wordiable & { opening: EditorState; at: number; isNew: boolean };

const plugins = [
	history(),
	keymap({ 'Mod-z': undo, 'Shift-Mod-z': redo, 'Mod-y': redo }),
	keymap(baseKeymap),
	keepLinks()
];

export class LetterEditor {
	state = $state.raw(EditorState.create({ schema, plugins }));
	swap = $state.raw<Swap | null>(null);
	draft = $state('');
	pick = $state.raw<(Place & { text: string }) | null>(null);
	input = $state<HTMLInputElement>();
	/** A rename that was saved by tapping away from it, until the letter changes again. */
	savedSwap = $state.raw<{ text: string; places: number } | null>(null);
	/** Letters this tab hasn't opened, because they wouldn't open or another tab saved them. */
	setAside = $state.raw({ text: '', opens: true });
	isSaved = $state(true);

	wordiables = $derived(wordiablesIn(this.state.doc));
	leftovers = $derived(this.swap ? [] : leftoversIn(this.state.doc, this.wordiables));
	isBlank = $derived(isBlank(this.state.doc));
	canUndo = $derived(undoDepth(this.state) > 0);
	pickCount = $derived(this.pick ? this.placesFor(this.pick).length : 0);
	pickInk = $derived(inkOf(nextId(this.wordiables)));

	#view: EditorView | undefined;
	#scroller: HTMLElement | undefined;
	#isPointing = false;

	mount(parent: HTMLElement, scroller: HTMLElement) {
		const doc = loadLetter();
		if (doc) this.state = EditorState.create({ doc, plugins });
		this.setAside = loadSetAside();
		this.#scroller = scroller;
		this.#view = new EditorView(
			{ mount: parent },
			{
				state: this.state,
				attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Cover letter' },
				scrollMargin: 32,
				scrollThreshold: 32,
				dispatchTransaction: (tr) => this.#dispatch(tr),
				decorations: (state) => this.#decorate(state),
				clipboardTextSerializer: ({ content }) => toText(content),
				handlePaste: (view, event) => {
					const text = event.clipboardData?.getData('text/plain');
					if (!text) return false;
					view.dispatch(view.state.tr.replaceSelection(toSlice(text)).scrollIntoView());
					return true;
				},
				handleDOMEvents: {
					pointerdown: () => void (this.#isPointing = true),
					keydown: () => void (this.#isPointing = false),
					mousedown: (_view, event) => {
						// Tapping the word being renamed shouldn't close the rename
						if ((event.target as Element).closest('.active')) event.preventDefault();
					},
					click: (view, event) => {
						const target = event.target as Element;
						const word = target.closest<HTMLElement>('.wordiable');
						if (word && !target.closest('.active'))
							this.open(Number(word.dataset.id), view.posAtDOM(word, 0));
					},
					dblclick: (view, event) => {
						const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
						if (!at || this.swap) return;
						const { tr } = view.state;
						const word = view.state.apply(tr.setSelection(TextSelection.create(tr.doc, at.pos)));
						this.link(pickFrom(word));
					}
				}
			}
		);
		return () => this.#view?.destroy();
	}

	/** Link a word everywhere it appears and start renaming it. */
	link(pick = this.pick) {
		if (!pick) return;
		const places = this.placesFor(pick);
		const at = places.findIndex(({ from }) => from === pick.from);
		const id = nextId(this.wordiables);
		this.#start({ id, was: [], text: pick.text, places, at, isNew: true });
	}

	/** Start renaming a linked word, from a tap in the letter or from the dock. */
	open(id: number, pos?: number) {
		this.#commit();
		const wordiable = this.wordiables.find((item) => item.id === id);
		if (!wordiable) return;
		const at = wordiable.places.findIndex(({ from, to }) => pos! >= from && pos! <= to);
		this.#start({ ...wordiable, at, isNew: false });
	}

	preview(draft: string) {
		if (!this.swap) return;
		this.draft = draft;
		const { opening, places, id, was, text } = this.swap;
		this.#show(opening.apply(fill(opening, places, { id, was, text: draft.trim() || text })));
	}

	/** Save the rename and go back to typing. */
	done() {
		this.#commit();
		this.#view?.focus();
		this.reveal();
	}

	/** Save when focus moves elsewhere in the page, and say so, since the name may be half typed. */
	leave() {
		// Switching to another app blurs the field too, but it's still the one in use on the way back
		if (!this.swap || document.activeElement === this.input) return;
		const { text: old, places } = this.swap;
		const text = this.draft.trim() || old;
		this.#commit();
		if (text !== old) this.savedSwap = { text, places: places.length };
	}

	next(step: number) {
		if (!this.swap) return;
		const { id } = this.swap;
		this.#commit();
		const index = this.wordiables.findIndex((item) => item.id === id) + step;
		this.open(this.wordiables.at(index % this.wordiables.length)!.id);
	}

	cancel() {
		if (!this.swap) return;
		const { opening } = this.swap;
		this.swap = null;
		this.#show(opening);
		this.#view?.focus();
	}

	unlink() {
		if (!this.swap) return;
		const { opening, places, isNew } = this.swap;
		if (isNew) return this.cancel();
		this.swap = null;
		const { tr } = opening;
		for (const { from, to } of places) tr.removeMark(from, to, schema.marks.wordiable);
		this.#save(opening.apply(closeHistory(tr.setMeta('fill', true))));
		this.#view?.focus();
	}

	replaceLeftover({ from, to, wordiable }: Leftover) {
		this.#save(this.state.apply(closeHistory(fill(this.state, [{ from, to }], wordiable))));
	}

	keepLeftover({ value, wordiable }: Leftover) {
		const kept = value.toLowerCase();
		const was = wordiable.was.filter((earlier) => earlier.toLowerCase() !== kept);
		this.#save(this.state.apply(fill(this.state, wordiable.places, { ...wordiable, was })));
	}

	write(text: string) {
		const { tr, doc } = this.state;
		tr.replace(0, doc.content.size, toSlice(text));
		tr.setSelection(TextSelection.atStart(tr.doc));
		this.#save(this.state.apply(closeHistory(tr)));
		this.#scroller?.scrollTo({ top: 0 });
	}

	undo() {
		undo(this.state, (tr) => this.#save(this.state.apply(tr)));
	}

	discardSetAside() {
		discardSetAside();
		// It may have been taking up the room this letter needs
		if (!this.isSaved) this.isSaved = saveLetter(this.state.doc);
		this.setAside = loadSetAside();
	}

	focus() {
		this.#view?.focus();
	}

	get text() {
		return toText(this.state.doc);
	}

	/** Keep the caret, or the word being renamed, clear of the dock and keyboard. */
	reveal(place?: Place) {
		const view = this.#view;
		const scroller = this.#scroller;
		if (!view || !scroller) return;
		const swapping =
			this.swap && wordiablesIn(view.state.doc).find(({ id }) => id === this.swap?.id);
		const target = place ?? (swapping ? swapping.places[Math.max(this.swap!.at, 0)] : undefined);
		if (!target && !view.hasFocus()) return;
		const { top, bottom } = view.coordsAtPos(target?.from ?? view.state.selection.head);
		const frame = scroller.getBoundingClientRect();
		const margin = 40;
		if (top < frame.top + margin) scroller.scrollTop += top - frame.top - margin;
		else if (bottom > frame.bottom - margin) scroller.scrollTop += bottom - frame.bottom + margin;
	}

	placesFor({ from, to, text }: Place & { text: string }) {
		const places = findPlain(this.state.doc, text);
		if (!places.some((place) => place.from === from)) places.push({ from, to });
		return places.sort((a, b) => a.from - b.from);
	}

	#start(swap: Omit<Swap, 'opening'>) {
		this.swap = { ...swap, opening: this.state };
		this.pick = null;
		this.savedSwap = null;
		this.preview(swap.text);
		// The field has to exist before this tap ends, or a phone won't open its keyboard
		flushSync();
		this.input?.focus({ preventScroll: true });
		this.input?.setSelectionRange(0, swap.text.length);
		this.reveal();
	}

	#commit() {
		if (!this.swap) return;
		const { opening, places, at, id, was, text: old, isNew } = this.swap;
		const text = this.draft.trim() || old;
		this.swap = null;
		if (text === old && !isNew) return this.#show(opening);

		const tr = fill(opening, places, {
			id,
			text,
			was: text === old ? was : remember(was, old, text)
		});
		// Carry on typing after the word that was tapped
		if (at >= 0) tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(places[at].to)));
		const saved = opening.apply(closeHistory(tr));
		this.#save(saved.apply(closeHistory(saved.tr)));
		this.#settle(id);
	}

	/** Let every copy fade from solid. A decoration would redraw the words and swallow the next click. */
	#settle(id: number) {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const solid = { background: 'var(--ink)', color: 'var(--paper)' };
		for (const word of this.#view?.dom.querySelectorAll(`[data-id="${id}"]`) ?? []) {
			word.animate([solid, { ...solid, offset: 0.3 }, {}], { duration: 900, easing: 'ease-out' });
		}
	}

	#dispatch(tr: Transaction) {
		const state = this.state.apply(tr);
		if (tr.docChanged) {
			this.pick = null;
			this.#isPointing = false;
			this.#save(state);
		} else {
			if (tr.selectionSet) this.pick = this.#pickFor(state);
			this.#show(state);
		}
	}

	/** Offer a selection, or a tapped word that looks worth linking. Never the word being typed. */
	#pickFor(state: EditorState) {
		const pick = pickFrom(state);
		if (!pick || !state.selection.empty) return pick;
		return this.#isPointing && /\p{Lu}|\p{N}|.{4}/u.test(pick.text) ? pick : null;
	}

	#save(state: EditorState) {
		// The word on offer is a position in the letter, and the letter has just changed
		this.pick = null;
		this.savedSwap = null;
		this.#show(state);
		this.isSaved = saveLetter(state.doc);
		// Saving can turn up a letter from another tab, or one that couldn't be read before
		this.setAside = loadSetAside();
	}

	#show(state: EditorState) {
		this.state = state;
		this.#view?.updateState(state);
	}

	#decorate({ doc }: EditorState) {
		if (isBlank(doc)) {
			return DecorationSet.create(doc, [Decoration.node(0, 2, { class: 'blank' })]);
		}
		const decorations = [];
		const swapping = this.wordiables.find(({ id }) => id === this.swap?.id);
		for (const { from, to } of swapping?.places ?? []) {
			decorations.push(Decoration.inline(from, to, { class: 'active' }));
		}
		for (const { from, to, wordiable } of this.leftovers) {
			const style = `--ink: ${inkOf(wordiable.id)}`;
			decorations.push(Decoration.inline(from, to, { class: 'leftover', style }));
		}
		return DecorationSet.create(doc, decorations);
	}
}
