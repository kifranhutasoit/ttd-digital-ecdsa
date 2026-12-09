<script>
	import { hexToBytes, toBase64 } from '#lib/crypto.js';

	/**
	 * Menampilkan satu nilai kriptografi (hex) dengan pilihan tampilan Base64 dan tombol salin.
	 * @type {{ label: string, hex: string, note?: string, mask?: boolean[] | null, tone?: 'plain' | 'valid' | 'invalid', base64?: boolean }}
	 */
	let { label, hex, note = '', mask = null, tone = 'plain', base64 = true } = $props();

	let mode = $state('hex');
	let copied = $state(false);

	const b64 = $derived.by(() => {
		try {
			return toBase64(hexToBytes(hex));
		} catch {
			return '';
		}
	});
	const shown = $derived(mode === 'hex' ? hex : b64);

	async function copy() {
		try {
			await navigator.clipboard.writeText(shown);
			copied = true;
			setTimeout(() => (copied = false), 1400);
		} catch {
			/* clipboard tidak tersedia */
		}
	}
</script>

<div class="min-w-0">
	<div class="mb-1 flex items-baseline justify-between gap-3">
		<span class="text-sm font-medium">{label}</span>
		<span class="flex items-center gap-1 text-xs text-ink-soft">
			{#if base64}
				<button
					type="button"
					class="rounded px-1.5 py-0.5 hover:text-ink"
					class:bg-paper={mode === 'hex'}
					class:text-ink={mode === 'hex'}
					aria-pressed={mode === 'hex'}
					onclick={() => (mode = 'hex')}>hex</button
				>
				<button
					type="button"
					class="rounded px-1.5 py-0.5 hover:text-ink"
					class:bg-paper={mode === 'b64'}
					class:text-ink={mode === 'b64'}
					aria-pressed={mode === 'b64'}
					onclick={() => (mode = 'b64')}>base64</button
				>
			{/if}
			<button type="button" class="rounded px-1.5 py-0.5 hover:text-ink" onclick={copy}>
				{copied ? 'Tersalin' : 'Salin'}
			</button>
		</span>
	</div>
	<div
		class="hex rounded-md border px-3 py-2"
		class:border-rule={tone === 'plain'}
		class:bg-white={tone === 'plain'}
		class:border-valid={tone === 'valid'}
		class:bg-valid-soft={tone === 'valid'}
		class:border-invalid={tone === 'invalid'}
		class:bg-invalid-soft={tone === 'invalid'}
	>
		{#if mask && mode === 'hex'}
			{#each hex.split('') as ch, i (i)}<span class:diff={mask[i]}>{ch}</span>{/each}
		{:else}
			{shown}
		{/if}
	</div>
	{#if note}<p class="mt-1 text-xs text-ink-soft">{note}</p>{/if}
</div>

<style>
	.diff {
		color: var(--color-stamp);
		font-weight: 600;
		text-decoration: underline;
		text-decoration-thickness: 1.5px;
		text-underline-offset: 3px;
	}
</style>
