<script lang="ts">
	import {
		addBackSlashes,
		flipWord,
		rainbow,
		removeBackSlashes,
		reverseParseText
	} from '$lib/strings';
	import { cleanText, text as textStore } from '$stores/text';
	import type { Word } from '$types';
	import { interpolateLab } from 'd3-interpolate';
	import { onDestroy, tick } from 'svelte';
	import { tweened, type Tweened } from 'svelte/motion';

	export let word: Word;

	export let textArea: HTMLTextAreaElement;

	let { index, string, type } = word;

	let flippedWord: string = flipWord(string, type);

	let isTextMenuActive: boolean = false;

	let htmlInput: HTMLInputElement;

	let clickTimer: ReturnType<typeof setTimeout> | undefined;

	let value: string = string;

	let inputValue: string;

	let delay = index * 10 + 200;

	const color: Tweened<string> = tweened(rainbow[7], {
		duration: 350,
		delay: delay,
		interpolate: interpolateLab
	});

	// Some touch browsers never send dblclick, so a second click while the timer runs counts as one
	const countClicks = () => {
		if (clickTimer) {
			handleDoubleClick();
			return;
		}
		clickTimer = setTimeout(() => {
			clickTimer = undefined;
			handleClick();
		}, 350);
	};

	const handleClick = () => {
		if (type === 'wordiableCopy') return;
		let splitted: string[] = $cleanText;
		let newText: string;
		textArea.focus({ preventScroll: true });
		splitted[index] = flippedWord;
		newText = reverseParseText(splitted.join(' '));
		textStore.set(newText);
	};

	const handleKeyDown = (event: KeyboardEvent) => {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		handleClick();
	};

	const handleDoubleClick = () => {
		if (type === 'wordiableCopy') return;
		clearTimeout(clickTimer);
		clickTimer = undefined;
		isTextMenuActive = true;
		selectText();
	};

	// The input only exists once Svelte swaps it in for the word
	const selectText = async () => {
		await tick();
		htmlInput.focus();
		htmlInput.select();
	};

	const handleInput = (event: KeyboardEvent) => {
		if (event.key === 'Enter') {
			event.preventDefault();
			let splitted: string[] = $cleanText;
			splitted = splitted.map((word) => {
				if (word === string || word === flippedWord) {
					return inputValue;
				} else {
					return word;
				}
			});
			textStore.set(reverseParseText(splitted.join(' ')));
			isTextMenuActive = false;
			textArea.focus({ preventScroll: true });
			textArea.setSelectionRange($textStore.length, $textStore.length);
		} else if (event.key === 'Escape') {
			event.preventDefault();
			isTextMenuActive = false;
			textArea.focus({ preventScroll: true });
			textArea.setSelectionRange($textStore.length, $textStore.length);
		}
	};

	onDestroy(() => clearTimeout(clickTimer));

	$: color.set(word.color);
	$: if (type === 'word') {
		inputValue = addBackSlashes(value);
	} else {
		inputValue = value;
	}
	$: value = removeBackSlashes(string);
	$: inputValue = addBackSlashes(value);
</script>

<span>
	{#if isTextMenuActive}
		<input
			bind:this={htmlInput}
			bind:value
			type="text"
			on:keydown={handleInput}
			style="width: {value.length}ch;"
		/>
	{:else}
		<span
			role="button"
			tabindex="0"
			on:click={countClicks}
			on:keydown={handleKeyDown}
			style="color: {$color}"
			class={word.type}
		>
			{#if word.isWordiable}
				<span class="back-slash">\</span>{removeBackSlashes(string)}<span class="back-slash">\</span
				>
			{:else}
				{string}
			{/if}
		</span>
	{/if}
</span>

<style lang="scss">
	span {
		pointer-events: auto;
		line-height: 1.12;
		.word {
			font-weight: 400;
		}
		// Bold with a stroke, since a heavier weight is wider than the textarea's text
		.wordiable {
			font-weight: 400;
			-webkit-text-stroke: 1.2px;
		}
		.wordiableCopy {
			font-weight: 400;
			cursor: text;
		}
		.back-slash {
			opacity: 0.15;
			-webkit-text-stroke: 0;
		}
		[role='button'] {
			cursor: pointer;

			&:focus {
				-webkit-text-stroke: 1.4px;
				transition: all 250ms ease-in-out;
			}
			&:active {
				transition: all 250ms ease-in-out;
				-webkit-text-stroke: 1.4px;
			}
		}

		input {
			top: 0;
			border: none;
			background-image: none;
			background-color: transparent;
			box-shadow: none;
			cursor: pointer;
		}
	}
</style>
