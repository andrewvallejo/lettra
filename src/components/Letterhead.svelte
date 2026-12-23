<script lang="ts">
	import type { LetterEditor } from '$lib/letter/editor.svelte';
	import { inks } from '$lib/letter/letter';
	import CopyButton from './CopyButton.svelte';

	type Props = { editor: LetterEditor; isReady: boolean };

	let { editor, isReady }: Props = $props();
</script>

<header>
	<h1>
		lettra
		<span class="colors" aria-hidden="true">
			{#each inks as ink (ink)}
				<span style:background={ink}></span>
			{/each}
		</span>
	</h1>
	{#if isReady && !editor.isBlank}
		<div class="actions">
			<button onclick={() => editor.write('')}>New</button>
			<div class="copy"><CopyButton {editor}>Copy letter</CopyButton></div>
		</div>
	{/if}
</header>

<style>
	header {
		display: flex;
		position: relative;
		flex: none;
		justify-content: space-between;
		align-items: center;
		height: calc(3rem + env(safe-area-inset-top));
		padding: env(safe-area-inset-top) var(--gutter) 0;
	}

	h1 {
		font-weight: 400;
		font-size: 1.375rem;
		line-height: 1;
	}

	/* A printer's colour bar */
	.colors {
		display: flex;
		gap: 2px;
		margin-top: 3px;

		span {
			width: 7px;
			height: 7px;
		}
	}

	.actions {
		display: flex;
		align-items: center;
		gap: 1rem;

		> button {
			min-height: 2.75rem;
			margin-right: -0.75rem;
			padding: 0 0.75rem;
			color: var(--quiet);
		}
	}

	.copy {
		display: none;
	}

	@media (min-width: 1000px) {
		header {
			position: sticky;
			z-index: 2;
			top: 0;
			height: 4rem;
			border-bottom: 1px solid var(--hairline);
			background: var(--grain) var(--paper);
			padding-inline: 2rem;
		}

		.actions > button {
			margin: 0;
		}

		.copy {
			display: block;
		}
	}
</style>
