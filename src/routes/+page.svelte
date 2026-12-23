<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { fade } from 'svelte/transition';
	import typeface from '@fontsource/newsreader/files/newsreader-latin-400-normal.woff2?url';
	import penface from '@fontsource/nothing-you-could-do/files/nothing-you-could-do-latin-400-normal.woff2?url';
	import Dock from '$components/Dock.svelte';
	import Letterhead from '$components/Letterhead.svelte';
	import { LetterEditor } from '$lib/letter/editor.svelte';
	import { PenPage } from '$lib/pen/page.svelte';
	import PenLines from '$lib/pen/PenLines.svelte';

	const RULE = 660;

	const editor = new LetterEditor();
	const pen = new PenPage(editor);
	const wide = new MediaQuery('min-width: 1000px');

	let letter: HTMLElement;
	let sheet: HTMLElement;
	let scroller: HTMLElement;
	let isReady = $state(false);
	let note = $state({ x: 0, y: 0 });
	let screen = $state({ top: 0, height: '100%', hasKeyboard: false });

	// An on-screen keyboard covers the page instead of resizing it, so follow what's still visible
	const fitScreen = () => {
		const { offsetTop, height, scale } = window.visualViewport!;
		if (scale > 1.01) return;
		const hasKeyboard = document.documentElement.clientHeight - height > 120;
		screen = { top: offsetTop, height: `${height}px`, hasKeyboard };
		requestAnimationFrame(() => editor.reveal());
	};

	onMount(() => {
		const unmount = editor.mount(letter, scroller);
		const putDown = pen.mount(sheet, scroller);
		isReady = true;
		fitScreen();
		window.visualViewport?.addEventListener('resize', fitScreen);
		window.visualViewport?.addEventListener('scroll', fitScreen);
		return () => {
			putDown();
			unmount();
			window.visualViewport?.removeEventListener('resize', fitScreen);
			window.visualViewport?.removeEventListener('scroll', fitScreen);
		};
	});

	// The letter has already been redrawn by the time its state changes
	$effect.pre(() => {
		void [editor.state, editor.swap, editor.pick, editor.leftovers, wide.current];
		if (isReady) pen.measure();
	});
</script>

<svelte:head>
	<title>Lettra</title>
	<link rel="preload" as="font" type="font/woff2" href={typeface} crossorigin="anonymous" />
	<link rel="preload" as="font" type="font/woff2" href={penface} crossorigin="anonymous" />
</svelte:head>

<main style:top="{screen.top}px" style:height={screen.height}>
	<div class="scroller" bind:this={scroller}>
		<Letterhead {editor} {isReady} />
		<div
			class="sheet"
			class:plain={!!editor.copied && editor.copied === editor.text}
			bind:this={sheet}
		>
			<div class="letter" bind:this={letter}></div>
			{#if isReady}
				<PenLines {editor} {pen} {note} isWide={wide.current} rule={RULE} />
				{#if editor.isBlank}
					<div class="invitation" aria-hidden="true" out:fade={{ duration: 120 }}>
						<svg viewBox="0 0 60 80">
							<path class="caret" d="M5 -28V-4" />
							<path d="M44 66C22 62 6 44 5 8" />
							<path d="M0 15L5 7L12 14" />
						</svg>
						paste your letter here
					</div>
				{/if}
				{#if wide.current}
					<Dock {editor} {pen} bind:note isWide hasKeyboard={false} />
				{/if}
			{/if}
		</div>
	</div>
	{#if isReady && !wide.current}
		<Dock {editor} {pen} isWide={false} hasKeyboard={screen.hasKeyboard} />
	{/if}
	<p class="unseen" role="status">{editor.copied && 'Copied'}</p>
</main>

<style>
	main {
		display: flex;
		position: fixed;
		left: 0;
		flex-direction: column;
		width: 100%;
	}

	.scroller {
		display: flex;
		position: relative;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		overflow: hidden auto;
		overscroll-behavior: contain;
		-webkit-overflow-scrolling: touch;
	}

	.sheet {
		display: flex;
		position: relative;
		flex: 1 0 auto;
		flex-direction: column;
		padding: 0 var(--gutter);
	}

	.letter {
		position: relative;
		z-index: 1;
		flex: 1 0 auto;
		padding: 0.5rem 0 3rem;
		outline: none;
		font-size: 1.1875rem;
		line-height: 1.9375rem;
		white-space: pre-wrap;
		white-space: break-spaces;
		overflow-wrap: break-word;
		font-variant-ligatures: none;
		touch-action: manipulation;

		/* The underline is a background, so it wraps with the word and can be drawn on */
		:global(.wordiable) {
			padding-bottom: 3px;
			background: linear-gradient(var(--ink) 0 0) 0 100% / 100% 1.5px no-repeat;
			color: var(--ink);
			-webkit-box-decoration-break: clone;
			box-decoration-break: clone;
			cursor: pointer;
		}

		:global(.wordiable:has(.active)) {
			background-color: var(--wash);
		}
	}

	/* What was copied is plain text, so for a moment that's what the page shows */
	.plain .letter :global(.wordiable) {
		background-size: 0 1.5px;
		color: inherit;
	}

	.plain :global(svg) {
		opacity: 0;
	}

	/* Read out, not shown: the button says the same thing */
	.unseen {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}

	.invitation {
		position: absolute;
		top: 5rem;
		left: 4.25rem;
		color: var(--quiet);
		font-size: 1.75rem;
		line-height: 1.2;
		font-family: var(--pen);
		white-space: nowrap;
		pointer-events: none;

		svg {
			position: absolute;
			top: -2.875rem;
			left: -3.3125rem;
			width: 60px;
			height: 80px;
			overflow: visible;
		}

		path {
			fill: none;
			stroke: var(--quiet);
			stroke-width: 1.5;
			stroke-linecap: round;
			stroke-linejoin: round;
		}

		.caret {
			stroke: var(--text);
			stroke-linecap: butt;
		}
	}

	/* The real caret takes over once the letter has focus */
	.letter:focus ~ .invitation .caret {
		opacity: 0;
	}

	@media (max-width: 340px) {
		.invitation {
			left: 3.75rem;
			font-size: 1.375rem;

			svg {
				left: -3.0625rem;
			}
		}
	}

	/* On a tablet, keep lines a comfortable length */
	@media (min-width: 640px) and (max-width: 999.9px) {
		main {
			left: 50%;
			width: 40rem;
			transform: translateX(-50%);
		}
	}

	@media (min-width: 1000px) {
		.sheet {
			width: 57.75rem;
			margin: 0 auto;
			padding: 0;

			&::after {
				position: absolute;
				top: 0;
				bottom: 0;
				left: var(--rule);
				width: 1px;
				background: var(--hairline);
				content: '';
			}
		}

		.letter {
			width: 38.75rem;
			padding: 3.5rem 0 6rem;
			font-size: 1.3125rem;
			line-height: 2.1875rem;
		}

		.invitation {
			top: 8.25rem;
			left: 3.25rem;
			font-size: 2.125rem;

			svg {
				left: -3.5rem;
			}
		}
	}
</style>
