<script lang="ts">
	import type { LetterEditor } from '$lib/letter/editor.svelte';
	import { inkOf } from '$lib/letter/letter';
	import { sample } from '$lib/letter/sample';
	import { penWidth } from '$lib/pen/handwriting';
	import type { PenPage } from '$lib/pen/page.svelte';
	import CopyButton from './CopyButton.svelte';

	type Props = {
		editor: LetterEditor;
		pen: PenPage;
		/** On a wide screen the dock is the letter's margin, and its rows are notes beside the text. */
		isWide: boolean;
		hasKeyboard: boolean;
		/** Where the pen leaves the note being written. */
		note?: { x: number; y: number };
	};

	let { editor, pen, isWide, hasKeyboard, note = $bindable({ x: 0, y: 0 }) }: Props = $props();

	const HEADER = 64;
	const LIST = 52;
	const GAP = 16;
	const DONE = 84;

	let problem = $state('');
	let problemTimer: ReturnType<typeof setTimeout>;
	let wordsHeight = $state(0);
	let notesHeight = $state(0);
	let dock = $state<HTMLElement>();
	let written = $state<HTMLElement>();
	let slipWidth = $state(0);
	let windowWidth = $state(0);
	let setAsideField = $state<HTMLTextAreaElement>();

	const leftover = $derived(editor.leftovers[0]);
	const listed = $derived(
		isWide ? editor.wordiables : editor.wordiables.filter(({ id }) => id !== editor.swap?.id)
	);
	const isOutOfView = $derived(pen.copies.length > 0 && !pen.inView.includes(true));

	// The words scroll once they'd push the notes off the bottom of a short window
	const listRoom = $derived(
		Math.max(
			pen.view.bottom - pen.view.top - HEADER - LIST - 2 * GAP - Math.max(notesHeight, 120),
			72
		)
	);
	const listHeight = $derived(Math.min(wordsHeight, listRoom));

	// A note sits level with the line it's about, clear of the word list and the window's edges
	const noteTop = $derived.by(() => {
		const beside = editor.swap
			? pen.anchor
			: (pen.picks[0]?.[0] ?? (editor.savedSwap ? undefined : pen.leftovers[0]?.boxes[0]));
		const highest = Math.max(LIST, pen.view.top + HEADER + GAP) + listHeight + GAP;
		const lowest = pen.view.bottom - notesHeight - GAP;
		return Math.max(highest, Math.min((beside?.top ?? 0) - 24, lowest));
	});

	// A long name is written smaller until it fits, and only then scrolls
	const room = $derived(isWide ? Math.min(windowWidth / 2 - 188, 420) : slipWidth - DONE);
	const inPen = $derived(penWidth(editor.draft || editor.swap?.text || ''));
	const size = $derived(
		(isWide ? [34, 28, 22] : [28, 24, 20]).find((px) => inPen * px <= room) ?? 20
	);

	$effect(() => {
		if (!isWide || !editor.swap || !dock || !written) return;
		note = { x: dock.offsetLeft - 6, y: noteTop + written.offsetTop + written.offsetHeight / 2 };
	});

	$effect(() => setAsideField?.select());

	const explain = (text: string) => {
		problem = text;
		clearTimeout(problemTimer);
		problemTimer = setTimeout(() => (problem = ''), 4000);
	};

	const count = (places: number) => (places === 1 ? '1 place' : `${places} places`);

	const paste = async () => {
		try {
			const text = await navigator.clipboard.readText();
			if (text.trim()) editor.write(text);
			else explain('Your clipboard is empty.');
		} catch {
			editor.focus();
			explain('Paste into the letter instead.');
		}
	};

	// Pressing a button here must not close the keyboard
	const keepFocus = (event: MouseEvent) => {
		if (!(event.target as Element).matches('input, textarea')) event.preventDefault();
	};

	const handleKeyDown = (event: KeyboardEvent) => {
		if (event.isComposing) return;
		if (event.key === 'Escape') editor.cancel();
		else if (event.key === 'Tab') editor.next(event.shiftKey ? -1 : 1);
		else return;
		event.preventDefault();
	};
</script>

{#snippet words()}
	{#each listed as { id, text, places } (id)}
		<button type="button" class="word" style:--ink={inkOf(id)} onclick={() => editor.open(id)}>
			<span class="square"></span>
			<span class="name">{text}</span>
			<small>×{places.length}</small>
		</button>
	{/each}
{/snippet}

{#snippet slip(swap: NonNullable<typeof editor.swap>)}
	<form
		class="slip"
		onsubmit={(event) => {
			event.preventDefault();
			editor.done();
		}}
	>
		<div class="about">
			{#if isOutOfView}
				<button type="button" class="places" onclick={() => editor.reveal()}>
					{pen.copies[0][0].top < pen.view.top ? '↑' : '↓'}
					{count(swap.places.length)}
				</button>
			{:else}
				<span class="places">{count(swap.places.length)}</span>
			{/if}
			{#if !isWide}
				<div class="words">{@render words()}</div>
			{/if}
			<button type="button" onclick={() => editor.unlink()}>Unlink</button>
		</div>
		<div
			class="write"
			bind:this={written}
			bind:clientWidth={slipWidth}
			class:drawn={pen.copies[0]?.[0].top < pen.view.bottom}
		>
			<input
				bind:this={editor.input}
				style:font-size="{size}px"
				style:width={isWide ? `${Math.min(Math.max(inPen * size + 10, 240), room)}px` : null}
				value={editor.draft}
				oninput={({ currentTarget }) => editor.preview(currentTarget.value)}
				onkeydown={handleKeyDown}
				onblur={() => editor.leave()}
				placeholder={swap.text}
				aria-label="Replace {swap.text} in {count(swap.places.length)}"
				type="text"
				enterkeyhint="done"
				autocomplete="off"
				autocapitalize={/^\p{Lu}/u.test(swap.text) ? 'words' : 'none'}
				autocorrect="off"
				spellcheck="false"
			/>
			{#if !isWide}
				<button class="solid">Done</button>
			{/if}
		</div>
		{#if isWide}
			<div class="keys">
				<button>↵ done</button>
				<button type="button" onclick={() => editor.cancel()}>esc cancel</button>
				{#if editor.wordiables.length > 1}
					<button type="button" onclick={() => editor.next(1)}>tab next word</button>
				{/if}
			</div>
		{/if}
	</form>
{/snippet}

{#snippet news()}
	{#if problem}
		<div class="row"><p role="status">{problem}</p></div>
	{/if}
	{#if editor.setAside.text}
		<div class="row">
			<p>
				{#if editor.isSetAsideShown}
					Couldn't copy it. Select it below instead.
				{:else}
					{editor.setAside.opens
						? "There's another saved letter"
						: "Your last letter wouldn't open"}{editor.isSaved
						? '.'
						: ", so this one isn't saved yet."}
				{/if}
			</p>
			<button class="solid" onclick={() => editor.copy(editor.setAside.text)}>
				{editor.copied === editor.setAside.text ? 'Copied ✓' : 'Copy text'}
			</button>
			<button class="quiet" onclick={() => editor.discardSetAside()}>Discard</button>
		</div>
		{#if editor.isSetAsideShown}
			<div class="row">
				<textarea
					bind:this={setAsideField}
					readonly
					value={editor.setAside.text}
					aria-label="The other letter"></textarea>
			</div>
		{/if}
	{/if}
	{#if !editor.isSaved && !editor.isBlank && !editor.setAside.text}
		<div class="row">
			<p role="status">This letter isn't saved. Copy it before you close this page.</p>
		</div>
	{/if}
	{#if editor.savedSwap}
		{@const { id, text, places } = editor.savedSwap}
		<div class="row" style:--ink={inkOf(id)}>
			<p>Changed in {count(places)} <b>{text}</b></p>
			<button class="outlined" onclick={() => editor.undo()}>Undo</button>
		</div>
	{:else if leftover}
		<div class="row" style:--ink={inkOf(leftover.wordiable.id)}>
			<button class="find" onclick={() => editor.reveal(leftover)}>
				Still says <b>{leftover.text}</b>
			</button>
			<button class="solid" onclick={() => editor.replaceLeftover(leftover)}>
				Use {leftover.wordiable.text}
			</button>
			<button class="quiet" onclick={() => editor.keepLeftover(leftover)}>Keep</button>
		</div>
	{/if}
{/snippet}

{#snippet offer(pick: NonNullable<typeof editor.pick>)}
	<button
		class="solid link"
		style:--ink={editor.pickInk}
		onclick={() => editor.link()}
		aria-label="Link {pick.text} in {count(editor.pickCount)}"
	>
		<span>Link {pick.text}</span>
		<small>×{editor.pickCount}</small>
	</button>
{/snippet}

<svelte:window bind:innerWidth={windowWidth} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={dock}
	class="dock"
	class:wide={isWide}
	class:swapping={editor.swap}
	class:has-keyboard={hasKeyboard}
	style:--ink={editor.swap && inkOf(editor.swap.id)}
	onmousedown={keepFocus}
>
	{#if isWide}
		<div class="list" class:long={wordsHeight > listRoom} style:max-height="{listRoom}px">
			<div bind:clientHeight={wordsHeight}>
				{@render words()}
				{#if !editor.isBlank && !editor.swap}
					<p>
						{editor.wordiables.length
							? 'Click a linked word to change it everywhere.'
							: 'Click a word that changes with each job.'}
					</p>
				{/if}
			</div>
		</div>
		<div class="notes" style:top="{noteTop}px" bind:clientHeight={notesHeight}>
			{#if editor.swap}
				{@render slip(editor.swap)}
			{:else}
				{#if editor.pick}{@render offer(editor.pick)}{/if}
				{@render news()}
				{#if editor.isBlank}
					<div class="row start">
						<button class="solid" onclick={paste}>Paste letter</button>
						<button class="quiet" onclick={() => editor.write(sample)}>Try a sample</button>
						{#if editor.canUndo}
							<button class="quiet" onclick={() => editor.undo()}>Undo</button>
						{/if}
					</div>
				{/if}
			{/if}
		</div>
	{:else if editor.swap}
		{@render slip(editor.swap)}
	{:else}
		{@render news()}
		<div class="row bar">
			{#if editor.isBlank}
				<button class="solid" onclick={paste}>Paste letter</button>
				<button class="quiet" onclick={() => editor.write(sample)}>Try a sample</button>
				{#if editor.canUndo}
					<button class="quiet" onclick={() => editor.undo()}>Undo</button>
				{/if}
			{:else}
				{#if editor.pick || editor.wordiables.length}
					<div class="words">
						{#if editor.pick}{@render offer(editor.pick)}{/if}
						{@render words()}
					</div>
				{:else}
					<p>Tap a word that changes with each job.</p>
				{/if}
				<CopyButton {editor}>Copy</CopyButton>
			{/if}
		</div>
	{/if}
</div>

<style>
	.dock:not(.wide) {
		position: relative;
		flex: none;
		border-top: 1px solid var(--hairline);
		background: var(--slip);
		padding-bottom: env(safe-area-inset-bottom);

		&.has-keyboard {
			padding-bottom: 0;
		}

		/* The dock turns into the slip of paper being written on */
		&.swapping {
			background: var(--wash);
		}

		.row + .row {
			border-top: 1px solid var(--hairline);
		}
	}

	.row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 3.5rem;
		padding: 0.375rem 0.75rem 0.375rem var(--gutter);
	}

	p,
	.find,
	.places,
	.keys,
	.about {
		font-style: italic;
		font-size: 0.9375rem;
		line-height: 1.3;
	}

	p,
	.find {
		flex: 1;
		min-width: 0;
		text-align: left;
	}

	.find {
		min-height: 2.75rem;
	}

	b {
		display: block;
		overflow: hidden;
		color: var(--ink);
		font-weight: 400;
		font-style: normal;
		font-size: 1.125rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.words {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 1.125rem;
		min-width: 0;
		overflow-x: auto;
		padding-right: 1.25rem;
		scrollbar-width: none;
		mask-image: linear-gradient(to left, transparent, #000 1.25rem);
	}

	.word {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.4375rem;
		min-height: 2.75rem;
		font-style: normal;
		font-size: 1.0625rem;

		small {
			color: var(--quiet);
			font-size: 0.8125rem;
		}
	}

	.square {
		width: 9px;
		height: 9px;
		background: var(--ink);
	}

	.name {
		max-width: 11rem;
		overflow: hidden;
		color: var(--ink);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.link {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.5rem;

		span {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		small {
			flex: none;
			font-size: 0.8125rem;
		}
	}

	.solid {
		max-width: 45vw;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* The whole bar is free for the word on offer */
	.link.solid {
		max-width: 100%;
		padding: 0 0.75rem;
	}

	.outlined {
		flex: none;
		min-height: 2.75rem;
		border: 1px solid var(--ink);
		padding: 0 1rem;
		color: var(--ink);
	}

	.quiet {
		flex: none;
		min-height: 2.75rem;
		padding: 0 0.5rem;
	}

	.slip {
		padding: 0 0.75rem 0.375rem var(--gutter);
	}

	.about {
		display: flex;
		align-items: center;
		gap: 1rem;
		height: 2.5rem;

		> button {
			flex: none;
			min-height: 2.75rem;
			padding: 0 0.5rem;
			color: inherit;
			font-style: inherit;
			font-size: inherit;
		}

		.places {
			flex: none;
			padding-left: 0;
		}
	}

	.write {
		display: flex;
		position: relative;
		align-items: center;
		gap: 0.75rem;
	}

	/* The end of the pen line: down the left edge and along under the word being written */
	.dock:not(.wide) .write.drawn::before {
		position: absolute;
		top: -2.625rem;
		bottom: 0.125rem;
		left: calc(var(--trunk) - var(--gutter) - 0.75px);
		width: calc(var(--gutter) - var(--trunk) + 2px);
		border-bottom: 1.5px solid var(--ink);
		border-left: 1.5px solid var(--ink);
		border-bottom-left-radius: 7px;
		content: '';
		pointer-events: none;
	}

	input {
		flex: 1;
		width: 100%;
		min-width: 0;
		height: 2.75rem;
		border: none;
		border-radius: 0;
		outline: none;
		background: linear-gradient(var(--ink) 0 0) 0 calc(100% - 0.125rem) / 100% 1.5px no-repeat;
		color: var(--ink);
		line-height: 1;
		font-family: var(--pen);
		caret-color: var(--text);

		&::placeholder {
			color: var(--ink);
			opacity: 0.45;
		}

		&::selection {
			background: color-mix(in srgb, var(--ink) 22%, transparent);
		}
	}

	textarea {
		flex: 1;
		min-width: 0;
		height: 7rem;
		border: 1px solid var(--hairline);
		border-radius: 0;
		background: var(--paper);
		padding: 0.5rem;
		color: var(--text);
		font: inherit;
		font-size: 1rem;
		resize: none;
	}

	/* On a wide screen: the margin beside the letter */
	.wide {
		position: absolute;
		top: 0;
		bottom: 0;
		left: calc(var(--rule) + 1.5rem);
		width: 15rem;
		pointer-events: none;

		button,
		input,
		textarea {
			pointer-events: auto;
		}

		.list {
			position: sticky;
			top: calc(4rem + 1rem);
			margin-top: 3.25rem;
			overflow-y: auto;
			scrollbar-width: none;

			&.long {
				padding-bottom: 1.25rem;
				pointer-events: auto;
				mask-image: linear-gradient(to top, transparent, #000 1.25rem);
			}

			p {
				padding-top: 0.625rem;
				color: var(--quiet);
			}

			.word + p {
				margin-top: 0.625rem;
				border-top: 1px solid var(--hairline);
			}
		}

		.word {
			min-height: 2.25rem;
		}

		.notes {
			position: absolute;
			width: 100%;
		}

		.row {
			flex-wrap: wrap;
			gap: 0.5rem 0.75rem;
			min-height: 0;
			padding: 0.5rem 0;
		}

		.row p,
		.find {
			flex-basis: 100%;
		}

		.quiet:first-of-type {
			padding-left: 0.5rem;
		}

		.solid {
			max-width: 100%;
		}

		.slip {
			padding: 0;
		}

		.about {
			height: 1.75rem;
		}

		input {
			flex: none;
			height: 3.25rem;
		}

		.keys {
			display: flex;
			gap: 0.875rem;
			color: var(--quiet);
			font-size: 0.8125rem;
			white-space: nowrap;

			button {
				padding: 0.5rem 0;
				font-style: inherit;
				font-size: inherit;
			}
		}
	}

	/* On a tablet the letter is a column, but the bar still crosses the screen */
	@media (min-width: 640px) {
		.dock:not(.wide) {
			border-top-color: transparent;
			box-shadow: 0 0 0 100vmax var(--slip);
			clip-path: inset(0 -100vmax);

			&.swapping {
				box-shadow: 0 0 0 100vmax var(--wash);
			}

			&::before {
				position: absolute;
				top: -1px;
				right: -100vmax;
				left: -100vmax;
				height: 1px;
				background: var(--hairline);
				content: '';
			}
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.dock:not(.wide) .slip {
			animation: rise 200ms var(--ease);
		}

		.dock:not(.wide) .row:not(.bar) {
			animation: rise 160ms var(--ease);
		}
	}

	@keyframes rise {
		from {
			transform: translateY(8px);
		}
	}
</style>
