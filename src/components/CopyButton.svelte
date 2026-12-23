<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { LetterEditor } from '$lib/letter/editor.svelte';
	import { loopAround } from '$lib/pen/strokes';

	type Props = { editor: LetterEditor; children: Snippet };

	let { editor, children }: Props = $props();

	const strays = $derived(editor.leftovers.length);
	const isCopied = $derived(editor.copied === editor.text && !!editor.copied);
</script>

<button class="solid" onclick={() => editor.copy()}>
	<!-- Both labels hold their place, so the button never changes width -->
	<span class:hidden={isCopied}>
		{@render children()}
		{#if strays}
			<span
				class="stray"
				aria-label="with {strays} old {strays === 1 ? 'word' : 'words'} still in it"
			>
				{strays}
				<svg viewBox="0 0 20 20" aria-hidden="true">
					<path d={loopAround({ left: 9, right: 11, top: 6, bottom: 13 })} />
				</svg>
			</span>
		{/if}
	</span>
	<span class:hidden={!isCopied} role="status">{isCopied ? 'Copied ✓' : ''}</span>
</button>

<style>
	button {
		display: grid;
		place-items: center;
		min-width: 5.5rem;

		> span {
			grid-area: 1 / 1;
			white-space: nowrap;
		}
	}

	.hidden {
		visibility: hidden;
	}

	.stray {
		display: inline-block;
		position: relative;
		margin: 0 0.125rem 0 0.5rem;
		font-size: 0.875rem;
	}

	svg {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 24px;
		height: 24px;
		overflow: visible;
		transform: translate(-50%, -50%);
	}

	path {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.4;
		stroke-linecap: round;
	}
</style>
