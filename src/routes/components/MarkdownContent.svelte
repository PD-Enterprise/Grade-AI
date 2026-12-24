<script lang="ts" module>
	let instanceCount = 0;
</script>

<script lang="ts">
	import { createDomRenderer, createHtmlRenderer, type HtmlOptions } from '@pierre/words/html';
	import '@pierre/words/styles.css';
	import { diffsCodePlugin, onHighlighterReady } from '$lib/utils/pierreMarkdown';
	import IconX from '~icons/ic/baseline-close';

	interface Props {
		source: string;
		streaming?: boolean;
	}
	const { source, streaming = false }: Props = $props();

	const idPrefix = `message-${++instanceCount}-`;
	let root = $state<HTMLDivElement | undefined>(undefined);
	let refreshKey = $state(0);
	let lightbox = $state<{ src: string; alt: string } | null>(null);
	let formatter: ReturnType<typeof createHtmlRenderer> | undefined;
	let renderer: ReturnType<typeof createDomRenderer> | undefined;
	let connected = false;

	// Keep the /api/image proxy for external images, as the old image renderer did.
	function urlTransform(url: string, key: 'href' | 'src'): string | null | undefined {
		if (key !== 'src') return url;
		if (url.startsWith('https://')) return `/api/image?url=${encodeURIComponent(url)}`;
		if (url.startsWith('/') || url.startsWith('./') || url.startsWith('../')) return url;
		return null;
	}

	const options: HtmlOptions = {
		math: true,
		idPrefix,
		plugins: { code: diffsCodePlugin },
		urlTransform
	};

	// Words' HTML formatter caches its first formatted revision per message.
	// When a code language finishes loading asynchronously, the cache still holds
	// the unhighlighted HTML. Recreating the formatter keeps the WASM session
	// (and therefore the stable DOM nodes) while forcing a fresh highlight pass.
	$effect(() => {
		const el = root;
		void refreshKey;
		if (!el) return;
		formatter?.dispose();
		formatter = createHtmlRenderer(options);
		renderer ??= createDomRenderer(el, options, formatter);
		if (!connected) {
			renderer.connect();
			connected = true;
		}
		renderer.update(source, streaming, streaming);
	});

	$effect(() =>
		onHighlighterReady(() => {
			refreshKey += 1;
		})
	);

	$effect(() => () => {
		renderer?.disconnect();
		formatter?.dispose();
		formatter = undefined;
		renderer = undefined;
		connected = false;
	});

	function onClick(event: MouseEvent) {
		const img = (event.target as HTMLElement | null)?.closest('img');
		if (!img?.src) return;
		lightbox = { src: img.src, alt: img.alt };
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') lightbox = null;
	}
</script>

<svelte:window onkeydown={onKeydown} />

<!-- eslint-disable-next-line svelte/no-click -->
<div bind:this={root} class="min-w-0" onclick={onClick} role="presentation"></div>

{#if lightbox}
	<div
		class="lightbox"
		role="dialog"
		aria-modal="true"
		aria-label={lightbox.alt || 'Image preview'}
	>
		<button
			type="button"
			class="lightbox-backdrop"
			onclick={() => (lightbox = null)}
			aria-label="Close preview"
		></button>
		<div class="lightbox-content">
			<button
				type="button"
				class="lightbox-close"
				onclick={() => (lightbox = null)}
				aria-label="Close"
			>
				<IconX class="h-5 w-5" />
			</button>
			<img src={lightbox.src} alt={lightbox.alt} class="mt-0 mb-0" />
			{#if lightbox.alt}
				<p class="lightbox-caption">{lightbox.alt}</p>
			{/if}
		</div>
	</div>
{/if}

<style>
	.lightbox {
		position: fixed;
		inset: 0;
		z-index: 100;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1.5rem;
	}
	.lightbox-backdrop {
		position: absolute;
		inset: 0;
		background: rgba(0, 0, 0, 0.8);
		border: none;
		cursor: zoom-out;
	}
	.lightbox-content {
		position: relative;
		max-width: min(90vw, 64rem);
		max-height: 90vh;
		overflow: auto;
		border: 1px solid var(--border);
		border-radius: 0.75rem;
		background: var(--card);
	}
	.lightbox-content img {
		display: block;
		width: 100%;
		height: auto;
		max-height: 75vh;
		object-fit: contain;
		background: #0d0d0d;
	}
	.lightbox-caption {
		padding: 0.5rem 0.75rem;
		font-size: 0.75rem;
		color: var(--muted-foreground);
	}
	.lightbox-close {
		position: absolute;
		top: 0.5rem;
		right: 0.5rem;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.375rem;
		border-radius: 9999px;
		background: rgba(0, 0, 0, 0.6);
		color: #fff;
		cursor: pointer;
	}
</style>
