<script>
	/** Cap hasil verifikasi yang "dihentakkan" ke layar saat hasil muncul. */
	/** @type {{ valid: boolean, size?: number }} */
	let { valid, size = 168 } = $props();

	const text = $derived(
		valid ? 'TERVERIFIKASI ✦ SHA-256 ✦ ECDSA P-256 ✦ ' : 'TIDAK VALID ✦ DITOLAK ✦ TIDAK VALID ✦ DITOLAK ✦ '
	);
	const uid = $props.id();
	const id = `arc-${uid}`;
</script>

<svg
	viewBox="0 0 200 200"
	width={size}
	height={size}
	class="stamp shrink-0"
	style="--c: {valid ? 'var(--color-valid)' : 'var(--color-invalid)'}"
	role="img"
	aria-label={valid ? 'Cap: valid' : 'Cap: tidak valid'}
>
	<defs>
		<path id={id} d="M100,100 m-70,0 a70,70 0 1,1 140,0 a70,70 0 1,1 -140,0" />
	</defs>
	<circle cx="100" cy="100" r="94" fill="none" stroke="var(--c)" stroke-width="5" />
	<circle cx="100" cy="100" r="84" fill="none" stroke="var(--c)" stroke-width="1.5" />
	<circle cx="100" cy="100" r="56" fill="none" stroke="var(--c)" stroke-width="1.5" />
	<text fill="var(--c)" font-size="13.5" font-weight="600" letter-spacing="1.6" font-family="var(--font-sans)">
		<textPath href="#{id}" textLength="430">{text}</textPath>
	</text>
	<circle cx="100" cy="100" r="44" fill="var(--c)" />
	{#if valid}
		<path d="M80 101l14 14 27-29" fill="none" stroke="white" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
	{:else}
		<path d="M83 83l34 34M117 83l-34 34" fill="none" stroke="white" stroke-width="9" stroke-linecap="round" />
	{/if}
</svg>

<style>
	.stamp {
		transform: rotate(-8deg);
		animation: thump 520ms cubic-bezier(0.2, 0.9, 0.25, 1.15) both;
	}
	@keyframes thump {
		0% {
			transform: scale(1.9) rotate(-22deg);
			opacity: 0;
		}
		55% {
			transform: scale(0.94) rotate(-6deg);
			opacity: 1;
		}
		100% {
			transform: scale(1) rotate(-8deg);
		}
	}
</style>
