<script lang="ts">
	import { onMount } from 'svelte';
	import Dock from '$components/Dock.svelte';
	import Letterhead from '$components/Letterhead.svelte';
	import { LetterEditor } from '$lib/letter/editor.svelte';

	const editor = new LetterEditor();

	let letter: HTMLElement;
	let scroller: HTMLElement;
	let isReady = $state(false);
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
		isReady = true;
		fitScreen();
		window.visualViewport?.addEventListener('resize', fitScreen);
		window.visualViewport?.addEventListener('scroll', fitScreen);
		return () => {
			unmount();
			window.visualViewport?.removeEventListener('resize', fitScreen);
			window.visualViewport?.removeEventListener('scroll', fitScreen);
		};
	});
</script>

<svelte:head>
	<title>Lettra</title>
</svelte:head>

<main style:top="{screen.top}px" style:height={screen.height}>
	<div class="scroller" bind:this={scroller}>
		<Letterhead canClear={isReady && !editor.isBlank} onclear={() => editor.write('')} />
		<div class="letter" bind:this={letter}></div>
	</div>
	{#if isReady}
		<Dock {editor} hasKeyboard={screen.hasKeyboard} />
	{/if}
</main>

<style>
	main {
		display: flex;
		position: fixed;
		left: 0;
		flex-direction: column;
		width: 100%;
		background: var(--paper);
	}

	.scroller {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 0 max(1.25rem, env(safe-area-inset-left));
		-webkit-overflow-scrolling: touch;
	}

	.letter {
		flex: 1 0 auto;
		padding: 0.5rem 0 3rem;
		outline: none;
		font-family: var(--letter);
		font-size: 1.1875rem;
		line-height: 1.6;
		white-space: pre-wrap;
		white-space: break-spaces;
		overflow-wrap: break-word;
		font-variant-ligatures: none;
		touch-action: manipulation;

		:global(.blank::before) {
			float: left;
			height: 0;
			color: var(--quiet);
			content: 'Paste a cover letter, or start typing.';
			pointer-events: none;
		}

		/* At rest a wordiable is a filled-in blank on a form letter */
		:global(.wordiable) {
			color: var(--ink);
			box-shadow: 0 2px 0 var(--ink);
			cursor: pointer;
		}

		/* While it's being renamed, every copy turns solid, like the dock */
		:global(.active) {
			border-radius: 1px;
			background: var(--ink);
			box-shadow: 0 0 0 2px var(--ink);
			color: var(--paper);
			-webkit-box-decoration-break: clone;
			box-decoration-break: clone;
		}

		:global(.settling) {
			animation: settle 900ms ease-out;
		}

		/* An old value that a swap didn't reach */
		:global(.leftover) {
			outline: 1.5px dashed var(--ink);
			outline-offset: 0;
		}
	}

	@keyframes settle {
		0%,
		30% {
			background: var(--ink);
			color: var(--paper);
		}
	}

	@media (min-width: 760px) {
		main {
			left: 50%;
			width: 46rem;
			transform: translateX(-50%);
		}

		.scroller {
			padding: 1rem 4.5rem 0;
		}

		.letter {
			font-size: 1.25rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.letter :global(.settling) {
			animation: none;
		}
	}
</style>
