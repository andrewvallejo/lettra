<script lang="ts">
	import { space } from '$lib/strings';
	import { instructions } from '$stores/instructions';
	import { parsedText, text } from '$stores/text';
	import { words } from '$stores/words';
	import LiveWord from './LiveWord.svelte';

	let textArea: HTMLTextAreaElement;

	const typeInstructions = () => {
		const interval = setInterval(() => {
			if ($instructions.active && $instructions.script.length > $text.length) {
				$text += $instructions.script[$text.length];
			} else {
				clearInterval(interval);
			}
		}, 35);
	};

	const clearInstructions = (): void => {
		if ($instructions.active && $text.length >= $instructions.script.length) {
			instructions.toggle();
			text.set('');
			textArea.focus();
		}
	};

	const handleKeyDown = (event: KeyboardEvent): void => {
		if ($instructions.active) event.preventDefault();
		clearInstructions();
	};

	$: if (!$text && $instructions.active) typeInstructions();
	$: if ($text) {
		words.setWords($parsedText);
	} else {
		words.clear();
	}
	$: words.setWords($parsedText);
</script>

<svelte:window on:keydown={handleKeyDown} />

<div class="editor">
	{#if $instructions.active}
		<button class="start" aria-label="Clear editor and begin" on:click={clearInstructions}></button>
	{/if}
	<div class="container">
		{#if $text}
			<p class="live-text">
				{#each $words as word}
					{#key word.string + word.color}
						{#if word.string === '<br>'}
							<br />
						{:else}
							<span>
								<LiveWord {word} {textArea} />
							</span>{space}
						{/if}
					{/key}
				{/each}
			</p>
		{/if}
		<label for="editor">Editor</label>
		<textarea
			id="editor"
			name="editor"
			class="text-input"
			bind:value={$text}
			bind:this={textArea}
			spellcheck="false"></textarea>
	</div>
</div>

<style lang="scss">
	@media (max-width: 800px) {
		.editor {
			height: 100%;
		}
	}
	.editor {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		width: 66rem;
		min-width: min(25rem, 100%);
		height: clamp(13rem, 94%, 50rem);
		border: 20px solid #e5e5e5;
		border-radius: 7px;

		.start {
			position: absolute;
			inset: 0;
			z-index: 2;
			border: none;
			background: none;
			cursor: text;
		}
		label[for='editor'] {
			position: absolute;
			font-size: 0;
		}
		// Both layers share one grid cell, so they grow and scroll together
		.container {
			display: grid;
			grid-template: minmax(max-content, 1fr) / 100%;
			position: relative;
			width: 100%;
			height: 100%;
			border: 2.5px solid grey;
			overflow-y: auto;
			// Keep a double-tap from zooming the page
			touch-action: manipulation;

			.live-text {
				z-index: 1;
				grid-area: 1 / 1;
				pointer-events: none;
				white-space: pre-wrap;
				overflow-wrap: break-word;

				& span:has(:global(.wordiableCopy)):hover {
					opacity: 0.8;
				}

				& span:has(:global(.wordiableCopy)):not(:hover) {
					opacity: 1;
				}
				&:hover > span:has(:global(.wordiable)) {
					opacity: 0.75;
				}
				&:hover > span:has(:global(.word)) {
					opacity: 0.55;
				}

				&:hover > span:has(:global(.wordiable)):hover {
					opacity: 1;
				}
				&:hover > span:has(:global(.word)):hover {
					opacity: 0.8;
				}

				span {
					opacity: 1;
					transition: opacity 0.2s ease 0.1s;
				}
			}

			.text-input {
				grid-area: 1 / 1;
				width: 100%;
				padding: 0;
				border: none;
				outline: none;
				color: transparent;
				resize: none;
				background: eggshell;
				caret-color: black;

				// Keep selected text hidden so it doesn't show behind the live text
				&::selection {
					color: transparent;
					background: highlight;
				}
			}
		}
	}
</style>
