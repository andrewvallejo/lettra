<script lang="ts">
	type Props = { canClear: boolean; onclear: () => void };

	let { canClear, onclear }: Props = $props();
</script>

<header>
	<h1 aria-label="Lettra">
		{#each 'lettra' as letter, index}
			<span aria-hidden="true" style="--ink: var(--ink-{index})">{letter}</span>
		{/each}
	</h1>
	{#if canClear}
		<button onclick={onclear}>New</button>
	{/if}
</header>

<style>
	header {
		display: flex;
		flex: none;
		justify-content: space-between;
		align-items: center;
		height: calc(3.5rem + env(safe-area-inset-top));
		padding-top: env(safe-area-inset-top);
	}

	h1 {
		display: flex;
		gap: 2px;
		font-weight: 700;
		font-size: 1.25rem;
		line-height: 1.15;
		font-family: var(--type);
	}

	span {
		border-bottom: 2px solid var(--ink);
	}

	button {
		margin-right: -0.75rem;
		padding: 0.75rem;
		color: var(--quiet);
		font-size: 0.9375rem;
	}
</style>
