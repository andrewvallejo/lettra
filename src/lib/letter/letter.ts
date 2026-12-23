import { Fragment, Schema, Slice, type Node } from 'prosemirror-model';

// A letter is plain lines of text. A wordiable is a mark on that text, so linked words
// stay ordinary text that the browser can wrap, select and edit.
export const schema = new Schema({
	nodes: {
		doc: { content: 'line+' },
		line: { content: 'text*', parseDOM: [{ tag: 'p' }, { tag: 'div' }], toDOM: () => ['p', 0] },
		text: {}
	},
	marks: {
		wordiable: {
			// `was` holds earlier values, so a leftover mention can be found after a swap
			attrs: { id: {}, was: { default: [] } },
			inclusive: false,
			toDOM: ({ attrs }) => [
				'span',
				{ class: 'wordiable', 'data-id': attrs.id, style: `--ink: ${inkOf(attrs.id)}` },
				0
			]
		}
	}
});

export const inks = [0, 1, 2, 3, 4, 5, 6].map((id) => `var(--ink-${id})`);
export const inkOf = (id: number) => inks[id % inks.length];

const toLines = (text: string) =>
	text
		.replace(/\r\n?/g, '\n')
		.replace(/\u00a0/g, ' ')
		.replace(/\n+$/, '')
		.split('\n')
		.map((line) => schema.node('line', null, line ? schema.text(line) : undefined));

export const toSlice = (text: string) => new Slice(Fragment.from(toLines(text)), 1, 1);

export const toText = (content: Node | Fragment) => {
	const lines: string[] = [];
	content.forEach((line) => lines.push(line.textContent));
	return lines.join('\n');
};

export const isBlank = (doc: Node) => doc.childCount === 1 && !doc.firstChild?.content.size;
