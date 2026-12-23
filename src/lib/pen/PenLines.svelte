<script lang="ts">
	import { untrack } from 'svelte';
	import { quadInOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import type { LetterEditor } from '$lib/letter/editor.svelte';
	import { inkOf } from '$lib/letter/letter';
	import { TRUNK, type PenPage } from './page.svelte';
	import {
		arrowTo,
		branchFromLeft,
		branchFromRight,
		laneOf,
		loopAround,
		underlineOf,
		wideLaneOf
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

	const drawn = $derived(editor.swap?.id ?? -1);
	const lines = $derived(pen.copies.map((boxes) => (isWide ? boxes.at(-1)! : boxes[0])));
	const seen = $derived(lines.filter((_, index) => pen.inView[index]));

	// The line is drawn from the input outward, so it starts at the bottom edge of what's on screen.
	// Everything past the edges is already there when it scrolls into view.
	let opened = $state({ top: 0, bottom: 0 });
	$effect.pre(() => {
		void drawn;
		opened = untrack(() => pen.view);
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
		seen.length > 1 ? `M${rule} ${wideLaneOf(seen[0])}V${wideLaneOf(seen.at(-1)!)}` : ''
	);
	const arrow = $derived(isWide && pen.anchor ? arrowTo(note, rule, pen.anchor) : undefined);

	type Stroke = { delay?: number; duration?: number };

	// Every path counts as one unit long, so a line that changes shape while it's drawn stays whole
	const stroke = (duration: number, delay: number, offset: (t: number) => number) =>
		prefersReducedMotion.current
			? { duration: 120, css: (t: number) => `stroke-opacity: ${t}` }
			: {
					delay,
					duration,
					easing: quadInOut,
					css: (t: number) => `stroke-dasharray: 1 2; stroke-dashoffset: ${offset(t)}`
				};

	const penIn = (_: SVGPathElement, { delay = 0, duration = 420 }: Stroke = {}) =>
		stroke(duration, delay, (t) => 1.02 * (1 - t));

	/** The line lifts from the input first, so it ends up in the words. */
	const penOut = (_: SVGPathElement, { delay = 0, duration = 160 }: Stroke = {}) =>
		stroke(duration, delay, (t) => 3 - 1.02 * (1 - t));
</script>

<svg aria-hidden="true" class:wide={isWide}>
	{#each pen.picks as boxes}
		{#each boxes as box}
			<path class="pick" d="M{box.left} {underlineOf(box)}H{box.right}" />
		{/each}
	{/each}

	{#each pen.leftovers as { id, boxes }, index (`${id} ${index}`)}
		<g style:--ink={inkOf(id)}>
			{#each boxes as box}
				<path pathLength="1" d={loopAround(box)} in:penIn={{ duration: 240 }} />
			{/each}
			{#if !isWide}
				<text x={pen.size.width - 19} y={boxes[0].bottom - 2}>?</text>
			{/if}
		</g>
	{/each}

	{#key drawn}
		{#if drawn >= 0}
			<g style:--ink={inkOf(drawn)}>
				{#if isWide}
					{#if arrow}
						<path
							pathLength="1"
							d={arrow.line}
							in:penIn|global
							out:penOut|global={{ duration: 240 }}
						/>
						<path
							pathLength="1"
							d={arrow.head}
							in:penIn|global={{ delay: 380, duration: 100 }}
							out:penOut|global={{ delay: 180, duration: 60 }}
						/>
					{/if}
					<path
						pathLength="1"
						class="branch"
						d={span}
						in:penIn|global={{ delay: 80 }}
						out:penOut|global
					/>
				{:else if trunk}
					<path pathLength="1" d={trunk.below} out:fade|global={{ duration: 0 }} />
					<path pathLength="1" d={trunk.drawn} in:penIn|global out:penOut|global />
					<path pathLength="1" d={trunk.above} out:fade|global={{ duration: 0 }} />
				{/if}
				{#each lines as box}
					{#if !isWide || box !== pen.anchor}
						{@const order = Math.max(seen.length - 1 - seen.indexOf(box), 0)}
						<path
							pathLength="1"
							class="branch"
							d={isWide ? branchFromRight(rule, box) : branchFromLeft(TRUNK, box)}
							in:penIn|global={{ delay: 120 + Math.min(order * 60, 300), duration: 300 }}
							out:penOut|global={{ delay: 80 }}
						/>
					{/if}
				{/each}
			</g>
		{/if}
	{/key}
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

	/* These cross the whole line of text, so they stay fainter than the underlines above them */
	.wide .branch {
		stroke-width: 1;
		opacity: 0.45;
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
