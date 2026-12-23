/** One line of a word on the page, measured from the top left of the sheet. */
export type Box = { left: number; right: number; top: number; bottom: number };

const round = (value: number) => Math.round(value * 10) / 10;

const path = (parts: TemplateStringsArray, ...values: number[]) =>
	parts.reduce(
		(all, part, index) => all + part + (index < values.length ? round(values[index]) : ''),
		''
	);

/** Where a word's underline sits, and the clear strip below it that a line can run along. */
export const underlineOf = ({ bottom }: Box) => bottom + 2.25;
export const laneOf = ({ bottom }: Box) => bottom + 6;
export const wideLaneOf = ({ bottom }: Box) => bottom + 7;

/** From the trunk in the left margin, along the strip under the text, up into the word's underline. */
export const branchFromLeft = (trunk: number, box: Box) => {
	const lane = laneOf(box);
	const rise = Math.min(9, box.left - trunk - 7);
	if (rise < 4)
		return path`M${trunk} ${lane + 7}Q${trunk} ${underlineOf(box)} ${box.left} ${underlineOf(box)}`;
	return path`M${trunk} ${lane + 7}Q${trunk} ${lane} ${trunk + 7} ${lane}H${box.left - rise}Q${box.left - rise / 3} ${lane} ${box.left} ${underlineOf(box)}`;
};

/** From the rule beside the right margin, back along the line to the end of the word. */
export const branchFromRight = (rule: number, box: Box) => {
	const lane = wideLaneOf(box);
	return path`M${rule} ${lane}H${box.right + 9}Q${box.right + 3} ${lane} ${box.right} ${underlineOf(box)}`;
};

/** From a note in the margin to just under the end of the word it's about. */
export const arrowTo = (from: { x: number; y: number }, rule: number, box: Box) => {
	const lane = wideLaneOf(box);
	const tip = { x: box.right + 5, y: lane - 1 };
	const line = path`M${from.x} ${from.y}C${from.x - 26} ${from.y} ${rule + 8} ${lane + (from.y - lane) * 0.15} ${rule - 14} ${lane}`;
	const reach = rule - 14 > tip.x + 6 ? path`H${tip.x}` : path`L${tip.x} ${tip.y}`;
	const head = path`M${tip.x + 8} ${tip.y - 5}L${tip.x} ${tip.y}L${tip.x + 8} ${tip.y + 5}`;
	return { line: line + reach, head };
};

/** Squares a circle off a little, so a loop clears the first and last letters. */
const squared = (value: number) => Math.sign(value) * Math.abs(value) ** 0.72;

/** A loop drawn round a word in one go, running slightly past where it started. */
export const loopAround = ({ left, right, top, bottom }: Box) => {
	const centre = { x: (left + right) / 2, y: (top + bottom) / 2 + 1 };
	const across = (right - left) / 2 + 2.5;
	const down = (bottom - top) / 2 + 4.5;
	const steps = 28;
	const points = Array.from({ length: steps + 1 }, (_, step) => {
		const turn = (step / steps) * 2 * Math.PI * 1.06 - Math.PI * 0.62;
		const drift = 1 - 0.05 * (1 - step / steps) + 0.04 * Math.sin(turn * 2);
		return {
			x: centre.x + squared(Math.cos(turn)) * across * drift,
			y: centre.y + squared(Math.sin(turn)) * down * drift
		};
	});
	return points.reduce((all, { x, y }, index) => {
		if (!index) return path`M${x} ${y}`;
		const before = points[index - 1];
		return all + path`Q${before.x} ${before.y} ${(before.x + x) / 2} ${(before.y + y) / 2}`;
	}, '');
};

/** From the note on an empty page up to where the first line starts. */
export const curveToCaret = (note: { x: number; y: number }, caret: { x: number; y: number }) => ({
	line: path`M${note.x} ${note.y}C${note.x - 26} ${note.y - 6} ${caret.x - 2} ${caret.y + 44} ${caret.x} ${caret.y}`,
	head: path`M${caret.x - 5} ${caret.y + 8}L${caret.x} ${caret.y}L${caret.x + 6} ${caret.y + 7}`
});
