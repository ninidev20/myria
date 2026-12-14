<script lang="ts" module>
	export type NombreIcono =
		| 'buscar'
		| 'jugar'
		| 'aventura'
		| 'carreras'
		| 'construccion'
		| 'objetos'
		| 'interfaz'
		| 'compatible'
		| 'revision'
		| 'lugar'
		| 'mas'
		| 'lapiz'
		| 'exportar'
		| 'enlace'
		| 'borrar'
		| 'cerrar';
</script>

<script lang="ts">
	// Íconos de trazo propios (24×24), heredan el color del texto.
	let { nombre, tam = 20 }: { nombre: NombreIcono; tam?: number } = $props();
</script>

<svg
	width={tam}
	height={tam}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	focusable="false"
>
	{#if nombre === 'buscar'}
		<circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
	{:else if nombre === 'jugar'}
		<path d="M7 4.5v15l12-7.5z" fill="currentColor" />
	{:else if nombre === 'aventura'}
		<circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" />
	{:else if nombre === 'carreras'}
		<path d="M5 21V4" /><path d="M5 4h12l-2 4 2 4H5" />
	{:else if nombre === 'construccion'}
		<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5 12 12l8-4.5M12 12v9" />
	{:else if nombre === 'objetos'}
		<path d="M12 21v-7" /><path d="M12 14c-5 0-7-4-7-9 5 0 7 4 7 9zm0 0c0-5 2-9 7-9 0 5-2 9-7 9z" />
	{:else if nombre === 'interfaz'}
		<circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M10 2h4" />
	{:else if nombre === 'compatible'}
		<path d="m5 12.5 4.5 4.5L19 7.5" />
	{:else if nombre === 'revision'}
		<circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5h.01" />
	{:else if nombre === 'lugar'}
		<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />
	{:else if nombre === 'mas'}
		<circle cx="5" cy="12" r="1.4" fill="currentColor" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /><circle
			cx="19"
			cy="12"
			r="1.4"
			fill="currentColor"
		/>
	{:else if nombre === 'lapiz'}
		<path d="m4 20 1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" />
	{:else if nombre === 'exportar'}
		<path d="M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5" /><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
	{:else if nombre === 'enlace'}
		<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" /><path
			d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"
		/>
	{:else if nombre === 'borrar'}
		<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
	{:else if nombre === 'cerrar'}
		<path d="M6 6l12 12M18 6 6 18" />
	{/if}
</svg>
