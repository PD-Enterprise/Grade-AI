<script lang="ts" module>
	let instanceCount = 0;
</script>

<script lang="ts">
	import {
		createDomRenderer,
		createHtmlRenderer,
		defaultUrlTransform,
		type HtmlOptions
	} from '@pierre/words/html';
	import '@pierre/words/styles.css';
	import {
		diffsCodePlugin,
		normalizeMathDelimiters,
		onHighlighterReady
	} from '$lib/utils/pierreMarkdown';
	import IconX from '~icons/ic/baseline-close';

	interface Props {
		source: string;
		streaming?: boolean;
	}
	const { source, streaming = false }: Props = $props();

	const idPrefix = `message-${++instanceCount}-`;
	let root = $state<HTMLDivElement | undefined>(undefined);
	let lightbox = $state<{ src: string; alt: string } | null>(null);
	let formatter: ReturnType<typeof createHtmlRenderer> | undefined;
	let renderer: ReturnType<typeof createDomRenderer> | undefined;

	// Keep the /api/image proxy for external images, as the old image renderer did.
	// hrefs go through the same allowlist as the renderer's built-in one, so
	// javascript:, data: and vbscript: URLs never survive as link targets.
	function urlTransform(url: string, key: 'href' | 'src'): string | null | undefined {
		if (key === 'src') {
			if (url.startsWith('https://')) return `/api/image?url=${encodeURIComponent(url)}`;
			if (url.startsWith('/') || url.startsWith('./') || url.startsWith('../')) return url;
			return null;
		}
		const safe = defaultUrlTransform(url);
		return safe ?? undefined;
	}

	const options: HtmlOptions = {
		math: true,
		idPrefix,
		plugins: { code: diffsCodePlugin },
		urlTransform
	};

	// Keep one formatter and one DOM renderer for the life of this component.
	// The formatter's per-message caches (including the code plugin cache) must
	// be reset when a code language finishes loading asynchronously, otherwise
	// Words keeps serving the first, unhighlighted revision.
	$effect(() => {
		const el = root;
		if (!el || formatter || renderer) return;
		formatter = createHtmlRenderer(options);
		renderer = createDomRenderer(el, options, formatter);
		renderer.connect();
	});

	$effect(() => {
		const el = root;
		if (!el || !formatter || !renderer) return;
		renderer.update(normalizeMathDelimiters(source), streaming, streaming);
	});

	$effect(() =>
		onHighlighterReady(() => {
			// Reset the formatter's caches so the current source is re-parsed
			// with the now-loaded languages, then re-apply it to the DOM.
			formatter?.configure(options);
			renderer?.update(normalizeMathDelimiters(source), streaming, streaming);
		})
	);

	$effect(() => () => {
		renderer?.disconnect();
		formatter?.dispose();
		formatter = undefined;
		renderer = undefined;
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
