<script>
	import { formatBytes } from '#lib/util.js';

	/**
	 * Area pilih/seret berkas.
	 * @type {{ label: string, hint?: string, accept?: string, file?: File | null, onpick?: (f: File | null) => void, id: string }}
	 */
	let { label, hint = '', accept = '', file = $bindable(null), onpick, id } = $props();

	let over = $state(false);
	/** @type {HTMLInputElement} */
	let input;

	/** @param {File | null} f */
	function set(f) {
		file = f;
		onpick?.(f);
	}
</script>

<div>
	<label for={id} class="field-label">{label}</label>
	<div
		role="presentation"
		class="relative flex items-center gap-3 rounded-md border border-dashed px-3 py-3 transition-colors"
		class:border-rule={!over && !file}
		class:border-line={file && !over}
		class:bg-white={!over}
		class:border-stamp={over}
		class:bg-stamp-soft={over}
		ondragover={(e) => {
			e.preventDefault();
			over = true;
		}}
		ondragleave={() => (over = false)}
		ondrop={(e) => {
			e.preventDefault();
			over = false;
			const f = e.dataTransfer?.files?.[0];
			if (f) set(f);
		}}
	>
		<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" class="shrink-0 text-ink-soft">
			<path d="M7 3h7l5 5v13H7z M14 3v5h5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
		</svg>
		<div class="min-w-0 flex-1 text-sm">
			{#if file}
				<div class="truncate font-medium">{file.name}</div>
				<div class="text-xs text-ink-soft">{formatBytes(file.size)}{file.type ? ` · ${file.type}` : ''}</div>
			{:else}
				<div class="text-ink-soft">Seret berkas ke sini atau <span class="font-medium text-ink underline underline-offset-2">pilih berkas</span></div>
				{#if hint}<div class="text-xs text-ink-soft">{hint}</div>{/if}
			{/if}
		</div>
		{#if file}
			<button type="button" class="relative z-10 text-xs text-ink-soft hover:text-ink" onclick={() => { set(null); input.value = ''; }}>Ganti</button>
		{/if}
		<input
			bind:this={input}
			{id}
			type="file"
			{accept}
			class="absolute inset-0 cursor-pointer opacity-0"
			class:pointer-events-none={!!file}
			onchange={(e) => set(e.currentTarget.files?.[0] ?? null)}
		/>
	</div>
</div>
