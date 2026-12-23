<script lang="ts">
	import { cubicIn, cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { draw, fade } from 'svelte/transition';
	import type { LetterEditor } from '$lib/letter/editor.svelte';
	import { inkOf } from '$lib/letter/letter';
	import { TRUNK, type PenPage } from './page.svelte';
	import {
		arrowTo,
		branchFromLeft,
		branchFromRight,
		laneOf,
		loopAround,
		underlineOf
	} from './strokes';

	type Props = {
		editor: LetterEditor;
		pen: PenPage;
		isWide: boolean;
		/** Where the note being written starts, on a wide screen. */
		note: { x: number; y: number };
		rule: number;
	};

	let { editor, pen, isWide, note, rule }: Props = $props();

	const ink = $derived(inkOf(editor.swap?.id ?? 0));
	const isDrawn = $derived(!!editor.swap && pen.inView.includes(true));
	const lines = $derived(pen.copies.map((boxes) => (isWide ? boxes.at(-1)! : boxes[0])));
	const seen = $derived(lines.filter((_, index) => pen.inView[index]));

	// The line is drawn from the input outward, so it starts at the bottom edge of what's on screen.
	// Everything past the edges is already there when it scrolls into view.
	let opened = $state({ top: 0, bottom: 0 });
	$effect.pre(() => {
		if (isDrawn) return;
		opened = pen.view;
	});

	const trunk = $derived.by(() => {
		if (!lines.length) return;
		const first = laneOf(lines[0]) + 7;
		const top = Math.max(first, opened.top - 20);
		return {
			drawn: `M${TRUNK} ${opened.bottom}V${Math.min(top, opened.bottom)}`,
			above: top > first ? `M${TRUNK} ${top}V${first}` : '',
			below: `M${TRUNK} ${opened.bottom}V${Math.max(opened.bottom, pen.size.height)}`
		};
	});
	const span = $derived(
		seen.length > 1 ? `M${rule} ${laneOf(seen[0])}V${laneOf(seen.at(-1)!)}` : ''
	);
	const arrow = $derived(isWide && pen.anchor ? arrowTo(note, rule, pen.anchor) : undefined);

	const penIn = (node: SVGPathElement, { delay = 0, duration = 260 } = {}) =>
		prefersReducedMotion.current
			? fade(node, { duration: 120 })
			: draw(node, { delay, duration, easing: cubicOut });
	const penOut = (node: SVGPathElement, { duration = 180 } = {}) =>
		prefersReducedMotion.current
			? fade(node, { duration: 120 })
			: draw(node, { duration, easing: cubicIn });
</script>

<svg aria-hidden="true">
	{#each pen.picks as boxes}
		{#each boxes as box}
			<path class="pick" d="M{box.left} {underlineOf(box)}H{box.right}" />
		{/each}
	{/each}

	{#each pen.leftovers as { id, boxes } (`${id} ${boxes[0].left} ${boxes[0].top}`)}
		<g style:--ink={inkOf(id)}>
			{#each boxes as box}
				<path d={loopAround(box)} in:penIn={{ duration: 240 }} />
			{/each}
			{#if !isWide}
				<text x={pen.size.width - 15} y={boxes[0].bottom - 2}>?</text>
			{/if}
		</g>
	{/each}

	{#if isDrawn}
		<g style:--ink={ink}>
			{#if isWide}
				{#if arrow}
					<path d={arrow.line} in:penIn|global out:penOut|global />
					<path d={arrow.head} in:penIn|global={{ delay: 220, duration: 80 }} out:penOut|global />
				{/if}
				<path class="branch" d={span} in:penIn|global={{ delay: 80 }} out:penOut|global />
			{:else if trunk}
				<path d={trunk.below} out:fade|global={{ duration: 80 }} />
				<path d={trunk.drawn} in:penIn|global out:penOut|global />
				<path d={trunk.above} out:fade|global={{ duration: 80 }} />
			{/if}
			{#each lines as box}
				{#if !isWide || box !== pen.anchor}
					{@const order = Math.max(seen.length - 1 - seen.indexOf(box), 0)}
					<path
						class="branch"
						d={isWide ? branchFromRight(rule, box) : branchFromLeft(TRUNK, box)}
						in:penIn|global={{ delay: 60 + Math.min(order * 30, 240) }}
						out:penOut|global
					/>
				{/if}
			{/each}
		</g>
	{/if}
</svg>

<style>
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		pointer-events: none;
	}

	path {
		fill: none;
		stroke: var(--ink);
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.branch {
		opacity: 0.7;
	}

	.pick {
		stroke: var(--quiet);
		stroke-dasharray: 0.1 4;
	}

	text {
		fill: var(--ink);
		font-size: 1.5rem;
		font-family: var(--pen);
	}
</style>
