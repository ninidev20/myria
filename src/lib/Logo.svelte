<script lang="ts">
	let { size = 28 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
	<polygon points="32,6 54,17 32,28 10,17" fill="#7ef0d2" />
	<polygon points="10,17 32,28 32,52 10,41" fill="#6f5ff0" />
	<polygon points="54,17 32,28 32,52 54,41" fill="#ff8a6b" />
	<circle cx="46" cy="48" r="9" fill="#ffd166" />
</svg>
