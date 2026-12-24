<script lang="ts">
	import type { LetterEditor } from '$lib/letter/editor.svelte';
	import { inkOf } from '$lib/letter/letter';
	import { sample } from '$lib/letter/sample';

	type Props = { editor: LetterEditor; hasKeyboard: boolean };

	let { editor, hasKeyboard }: Props = $props();

	let notice = $state('');
	let noticeTimer: ReturnType<typeof setTimeout>;
	let isSetAsideShown = $state(false);
	let setAsideField = $state<HTMLTextAreaElement>();

	const others = $derived(editor.wordiables.filter(({ id }) => id !== editor.swap?.id));
	const leftover = $derived(editor.leftovers[0]);

	$effect(() => setAsideField?.select());

	const say = (text: string) => {
		notice = text;
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = ''), 2500);
	};

	const count = (places: number) => (places === 1 ? '1 place' : `${places} places`);

	const paste = async () => {
		try {
			const text = await navigator.clipboard.readText();
			if (text.trim()) editor.write(text);
			else say('Your clipboard is empty');
		} catch {
			editor.focus();
			say('Paste into the letter instead');
		}
	};

	const copy = async (text: string) => {
		try {
			await navigator.clipboard.writeText(text);
			say('Copied');
		} catch {
			say("Couldn't copy. Select the text instead");
			// The letter is already on the page to select, but one that was set aside isn't
			isSetAsideShown = text === editor.setAside.text;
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

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="dock"
	class:swapping={editor.swap}
	class:has-keyboard={hasKeyboard}
	style:--ink={editor.swap && inkOf(editor.swap.id)}
	onmousedown={keepFocus}
>
	{#if editor.swap}
		{#if others.length}
			<div class="row words">
				{#each others as { id, text } (id)}
					<button class="word" onclick={() => editor.open(id)}>{text}</button>
				{/each}
			</div>
		{/if}
		<form
			class="row"
			onsubmit={(event) => {
				event.preventDefault();
				editor.done();
			}}
		>
			<div class="field">
				<div class="about">
					<span>In {count(editor.swap.places.length)}</span>
					<button type="button" onclick={() => editor.unlink()}>Unlink</button>
				</div>
				<input
					bind:this={editor.input}
					value={editor.draft}
					oninput={({ currentTarget }) => editor.preview(currentTarget.value)}
					onkeydown={handleKeyDown}
					onblur={() => editor.leave()}
					placeholder={editor.swap.text}
					aria-label="Replace {editor.swap.text} in {count(editor.swap.places.length)}"
					type="text"
					enterkeyhint="done"
					autocomplete="off"
					autocapitalize={/^\p{Lu}/u.test(editor.swap.text) ? 'words' : 'none'}
					autocorrect="off"
					spellcheck="false"
				/>
			</div>
			<button class="solid">Done</button>
		</form>
	{:else}
		{#if editor.setAside.text}
			<div class="row news">
				<p>
					<small>
						{editor.setAside.opens
							? "There's another saved letter"
							: "Your last letter wouldn't open"}{editor.isSaved
							? '.'
							: ", so this one isn't saved yet."}
					</small>
				</p>
				<button class="solid" onclick={() => copy(editor.setAside.text)}>Copy text</button>
				<button class="quiet" onclick={() => editor.discardSetAside()}>Discard</button>
			</div>
			{#if isSetAsideShown}
				<textarea
					readonly
					value={editor.setAside.text}
					aria-label="The other letter"
					bind:this={setAsideField}></textarea>
			{/if}
		{/if}
		{#if !editor.isSaved && !editor.isBlank && !editor.setAside.text}
			<div class="row news">
				<p role="status">
					<small>This letter isn't saved. Copy it before you close this page.</small>
				</p>
			</div>
		{/if}
		{#if editor.isBlank}
			<div class="row">
				<button class="solid" onclick={paste}>Paste letter</button>
				<button class="quiet" onclick={() => editor.write(sample)}>Try a sample</button>
				{#if editor.canUndo}
					<button class="quiet" onclick={() => editor.undo()}>Undo</button>
				{/if}
			</div>
		{:else}
			{#if editor.savedSwap}
				<div class="row news">
					<p class="find">
						<small>Changed in {count(editor.savedSwap.places)}</small>
						{editor.savedSwap.text}
					</p>
					<button class="quiet" onclick={() => editor.undo()}>Undo</button>
				</div>
			{:else if leftover}
				<div class="row news leftover" style:--ink={inkOf(leftover.wordiable.id)}>
					<button class="find" onclick={() => editor.reveal(leftover)}>
						<small>Still says</small>
						{leftover.text}
					</button>
					<button class="solid" onclick={() => editor.replaceLeftover(leftover)}>
						Use {leftover.wordiable.text}
					</button>
					<button class="quiet" onclick={() => editor.keepLeftover(leftover)}>Keep</button>
				</div>
			{/if}
			<div class="row">
				{#if editor.pick || editor.wordiables.length}
					<div class="words">
						{#if editor.pick}
							<button
								class="link"
								style:--ink={editor.pickInk}
								onclick={() => editor.link()}
								aria-label="Link {editor.pick.text} in {count(editor.pickCount)}"
							>
								<span>Link <strong>{editor.pick.text}</strong></span>
								<small>{editor.pickCount}</small>
							</button>
						{/if}
						{#each editor.wordiables as { id, text, places } (id)}
							<button class="word" style:--ink={inkOf(id)} onclick={() => editor.open(id)}>
								<span>{text}</span><small>{places.length}</small>
							</button>
						{/each}
					</div>
				{:else}
					<p>Pick a word that changes with each job.</p>
				{/if}
				<button class="solid" onclick={() => copy(editor.text)}>Copy</button>
			</div>
		{/if}
	{/if}
	<p class="notice" role="status">{notice}</p>
</div>

<style>
	textarea {
		display: block;
		width: calc(100% - 2.5rem);
		height: 8rem;
		margin: 0.5rem 1.25rem;
		border: 1px solid currentColor;
		border-radius: 0;
		background: none;
		padding: 0.5rem;
		color: inherit;
		font: inherit;
		font-size: 1rem;
		resize: none;
	}

	.dock {
		position: relative;
		flex: none;
		border-top: 2px solid var(--ink);
		background: var(--paper);
		padding-bottom: env(safe-area-inset-bottom);
		font-size: 1rem;

		&.has-keyboard {
			padding-bottom: 0;
		}

		&.swapping {
			background: var(--ink);
			color: var(--paper);
		}
	}

	.row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 3.5rem;
		padding: 0.375rem 0.75rem 0.375rem 1.25rem;

		@media (min-width: 760px) {
			padding-inline: 4.5rem;
		}

		&.news {
			border-bottom: 1px solid #0002;

			p {
				color: var(--ink);
			}
		}

		&.leftover {
			color: var(--ink);
		}
	}

	.swapping .words {
		min-height: 2.5rem;
		padding-block: 0;
	}

	.words {
		display: flex;
		flex: 1;
		gap: 1.25rem;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;
	}

	.word {
		flex: none;
		padding: 0.625rem 0;
		color: var(--ink);

		span {
			border-bottom: 2px solid;
			font-family: var(--letter);
			font-size: 1.0625rem;
		}

		small {
			margin-left: 0.375rem;
			font-size: 0.8125rem;
		}

		.swapping & {
			color: #fffd;
			font-family: var(--letter);
		}
	}

	.solid {
		flex: none;
		min-height: 2.75rem;
		padding: 0 1rem;
		background: var(--ink);
		color: var(--paper);
		font-weight: 600;

		.swapping & {
			background: var(--paper);
			color: var(--ink);
		}
	}

	.quiet {
		flex: none;
		min-height: 2.5rem;
		padding: 0 0.5rem;
		color: inherit;
	}

	.link {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.625rem;
		max-width: 100%;
		min-height: 2.75rem;
		padding: 0 0.875rem;
		background: var(--ink);
		color: var(--paper);

		span {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}

		small {
			flex: none;
			font-size: 0.875rem;
		}
	}

	.find {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-size: 1.125rem;
		line-height: 1.3;
		font-family: var(--letter);
		text-align: left;
		text-overflow: ellipsis;
		white-space: nowrap;

		small {
			display: block;
			font-size: 0.875rem;
			font-family: system-ui, sans-serif;
		}
	}

	.field {
		flex: 1;
		min-width: 0;
	}

	.about {
		display: flex;
		justify-content: space-between;
		align-items: center;
		color: #fffd;
		font-size: 0.875rem;

		button {
			margin: -0.5rem -0.5rem -0.75rem;
			padding: 0.75rem 0.5rem;
		}
	}

	input {
		width: 100%;
		border: none;
		border-bottom: 2px solid;
		border-radius: 0;
		outline: none;
		background: none;
		color: inherit;
		font-size: 1.375rem;
		line-height: 1.4;
		font-family: var(--letter);

		&::placeholder {
			color: #fff9;
		}

		&::selection {
			background: #fff4;
		}
	}

	p {
		flex: 1;
		color: var(--quiet);
	}

	.notice {
		position: absolute;
		right: 0.75rem;
		bottom: calc(100% + 0.75rem);
		padding: 0.5rem 0.75rem;
		background: #15171c;
		color: var(--paper);
		pointer-events: none;

		&:empty {
			display: none;
		}
	}
</style>
