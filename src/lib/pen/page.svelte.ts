import type { LetterEditor } from '$lib/letter/editor.svelte';
import type { Place } from '$lib/letter/wordiables';
import type { Box } from './strokes';

export const TRUNK = 9;

/** Where words sit on the sheet, so the pen can draw to them and notes can sit beside them. */
export class PenPage {
	/** Every copy of the word being renamed, one box for each line it runs over. */
	copies = $state.raw<Box[][]>([]);
	picks = $state.raw<Box[][]>([]);
	leftovers = $state.raw<{ id: number; boxes: Box[] }[]>([]);
	/** The part of the sheet that's on screen. */
	view = $state.raw({ top: 0, bottom: 0 });
	size = $state.raw({ width: 0, height: 0 });

	inView = $derived(
		this.copies.map(([first]) => first.bottom > this.view.top && first.top < this.view.bottom)
	);
	/** The copy a note belongs beside: the one that was tapped, or the nearest on screen. */
	anchor = $derived.by(() => {
		const tapped = this.#editor.swap?.at ?? -1;
		const index = tapped >= 0 ? tapped : Math.max(this.inView.indexOf(true), 0);
		return this.copies[index]?.at(-1);
	});

	#editor: LetterEditor;
	#sheet: HTMLElement | undefined;
	#scroller: HTMLElement | undefined;

	constructor(editor: LetterEditor) {
		this.#editor = editor;
	}

	mount(sheet: HTMLElement, scroller: HTMLElement) {
		this.#sheet = sheet;
		this.#scroller = scroller;
		const observer = new ResizeObserver(() => this.measure());
		observer.observe(sheet);
		observer.observe(scroller);
		const scrolled = () => this.#look();
		scroller.addEventListener('scroll', scrolled, { passive: true });
		document.fonts.ready.then(() => this.measure());
		return () => {
			observer.disconnect();
			scroller.removeEventListener('scroll', scrolled);
		};
	}

	/** Read positions after the letter has been drawn. They're sheet positions, so scrolling keeps them. */
	measure() {
		if (!this.#sheet) return;
		const editor = this.#editor;
		const { left, top, width, height } = this.#sheet.getBoundingClientRect();
		const boxesOf = (place: Place) => {
			const lines: Box[] = [];
			for (const rect of editor.rectsOf(place)) {
				if (!rect.width) continue;
				const last = lines.at(-1);
				const box = {
					left: rect.left - left,
					right: rect.right - left,
					top: rect.top - top,
					bottom: rect.bottom - top
				};
				if (last && Math.abs(last.top - box.top) < 6) {
					last.left = Math.min(last.left, box.left);
					last.right = Math.max(last.right, box.right);
				} else lines.push(box);
			}
			return lines;
		};
		const boxed = (places: Place[]) => places.map(boxesOf).filter((boxes) => boxes.length);

		const { swap, pick, wordiables, leftovers } = editor;
		this.size = { width, height };
		this.copies = boxed(wordiables.find(({ id }) => id === swap?.id)?.places ?? []);
		this.picks = pick && !swap ? boxed(editor.placesFor(pick)) : [];
		this.leftovers = leftovers
			.map((leftover) => ({ id: leftover.wordiable.id, boxes: boxesOf(leftover) }))
			.filter(({ boxes }) => boxes.length);
		this.#look();
	}

	#look() {
		if (!this.#sheet || !this.#scroller) return;
		const sheet = this.#sheet.getBoundingClientRect();
		const frame = this.#scroller.getBoundingClientRect();
		this.view = { top: frame.top - sheet.top, bottom: frame.bottom - sheet.top };
	}
}
