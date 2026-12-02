<script lang="ts">
	import type { ChatProvider, ChatRole } from '$lib/types';
	import 'katex/dist/katex.min.css';
	import 'highlight.js/styles/github-dark.css';
	import SvelteMarkdown from '@humanspeak/svelte-markdown';
	import { KatexRenderer, markedKatex } from '@humanspeak/svelte-markdown/extensions';
	import hljs from 'highlight.js';
	import { markedHighlight } from 'marked-highlight';
	import KatexBlock from './KatexBlock.svelte';
	import TableBlock from './TableBlock.svelte';
	import CodeBlock from './CodeBlock.svelte';
	import ImageBlock from './ImageBlock.svelte';
	import IconCircleAlert from '~icons/ic/baseline-error-outline';
	import IconX from '~icons/ic/baseline-close';
	import IconRotateCcw from '~icons/ic/baseline-replay';
	import IconVolume2 from '~icons/ic/baseline-volume-up';
	import IconSquare from '~icons/ic/baseline-stop';
	import type { RendererComponent, Renderers } from '@humanspeak/svelte-markdown';

	type SpeakStatus = 'idle' | 'loading' | 'playing';
	interface props {
		index: number;
		role: ChatRole;
		content: string;
		model?: string;
		provider?: ChatProvider;
		busy?: boolean;
		onResend?: () => void;
		activity?: string[];
		error?: boolean;
		warning?: string | string[];
		onRetry?: () => void;
		onDismiss?: () => void;
	}
	interface KatexRenderers extends Renderers {
		inlineKatex: RendererComponent;
		blockKatex: RendererComponent;
	}

	const {
		index,
		role,
		content,
		model = undefined,
		provider = undefined,
		busy = false,
		onResend,
		activity = [],
		error = false,
		warning = undefined,
		onRetry,
		onDismiss
	}: props = $props();
	const warnings = $derived(typeof warning === 'string' ? [warning] : (warning ?? []));
	function formatModelName(model?: string, provider?: ChatProvider) {
		if (!model) return undefined;
		if (provider === 'cloudflare' || model.startsWith('@cf/')) {
			return model.replace(/^@cf\//, '');
		}
		return model;
	}
	const displayModel = $derived(formatModelName(model, provider));
	const renderers: Partial<KatexRenderers> = {
		inlineKatex: KatexRenderer,
		blockKatex: KatexBlock,
		table: TableBlock,
		code: CodeBlock,
		image: ImageBlock
	};
	const highlightExtension = markedHighlight({
		langPrefix: 'hljs language-',
		highlight(code: string, lang: string) {
			if (lang && hljs.getLanguage(lang)) {
				return hljs.highlight(code, { language: lang }).value;
			}
			return hljs.highlightAuto(code).value;
		}
	});
	let smallScreen = $state(typeof window !== 'undefined' && window.innerWidth < 770);
	let status = $state<SpeakStatus>('idle');
	let currentContent = $state('');

	function sanitizeForTTS(text: string): string {
		return text
			.replace(/```[\s\S]*?```/g, ' code block. ')
			.replace(/`([^`]+)`/g, '$1')
			.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
			.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
			.replace(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g, ' math. ')
			.replace(/^#{1,6}\s+/gm, '')
			.replace(/^\s*[-+*]\s+/gm, '')
			.replace(/^\s*\d+\.\s+/gm, '')
			.replace(/[*_~`>#|\\]/g, '')
			.replace(/\n{2,}/g, '. ')
			.replace(/\n/g, ' ')
			.replace(/\s{2,}/g, ' ')
			.trim();
	}

	function stop() {
		window.speechSynthesis?.cancel();
		status = 'idle';
		currentContent = '';
	}
	async function speak(text: string) {
		if (!window.speechSynthesis) return;
		if (status !== 'idle') {
			stop();
			return;
		}
		status = 'loading';
		currentContent = text;
		const voices = window.speechSynthesis.getVoices();
		if (!voices.length) {
			await new Promise<void>((resolve) => {
				window.speechSynthesis.onvoiceschanged = () => resolve();
			});
		}
		const utterance = new SpeechSynthesisUtterance(sanitizeForTTS(text));
		utterance.onstart = () => {
			status = 'playing';
		};
		utterance.onend = () => {
			status = 'idle';
			currentContent = '';
		};
		utterance.onerror = (e) => {
			if (e.error === 'canceled' || e.error === 'interrupted') return;
			status = 'idle';
			currentContent = '';
		};
		window.speechSynthesis.speak(utterance);
	}
	function onResize() {
		smallScreen = window.innerWidth < 770;
	}
	$effect(() => {
		if (typeof window === 'undefined') return;
		window.addEventListener('resize', onResize);
		return () => window.removeEventListener('resize', onResize);
	});
</script>

<div
	class="message animate-enter flex w-full min-w-0"
	style={`animation-delay: ${Math.min(index * 30, 300)}ms; `}
>
	{#if role === 'user'}
		<div class="ml-auto max-w-xl min-w-0">
			<div
				class="wrap-break-words markdown-content rounded-2xl bg-primary/10 px-5 py-3 text-sm leading-relaxed text-foreground"
			>
				<SvelteMarkdown
					source={content}
					extensions={[markedKatex(), highlightExtension]}
					{renderers}
				/>
			</div>
		</div>
	{:else}
		<div
			class="group wrap-break-words markdown-content w-full min-w-0 text-sm leading-relaxed text-foreground max-md:text-xs"
		>
			{#if activity.length > 0}
				<div class="mb-3 space-y-1.5 text-xs text-muted-foreground/70">
					{#each activity as a, i (i)}
						<div class="flex items-center gap-2">
							<span class="loading loading-xs loading-spinner"></span>
							<span>{a}</span>
						</div>
					{/each}
				</div>
			{/if}
			{#if error}
				<div
					class="flex items-center gap-3 rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-sm text-error"
				>
					<IconCircleAlert class="h-4 w-4 shrink-0" />
					<span class="flex-1">There was an error</span>
					{#if onRetry}
						<button
							onclick={onRetry}
							class="shrink-0 rounded-md bg-error/20 px-3 py-1 font-medium transition-colors hover:bg-error/30"
						>
							Retry
						</button>
					{/if}
					{#if onDismiss}
						<button
							onclick={onDismiss}
							class="shrink-0 rounded-md p-1 transition-colors hover:bg-error/20"
							aria-label="Dismiss error"
						>
							<IconX class="h-3.5 w-3.5" />
						</button>
					{/if}
				</div>
			{:else if content === ''}
				{#if activity.length === 0}
					<span class="animate-pulse text-sm text-muted-foreground/60">Thinking…</span>
				{/if}
			{:else}
				<SvelteMarkdown
					source={content}
					extensions={[markedKatex(), highlightExtension]}
					{renderers}
				/>
				<div
					class="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground/50 transition-opacity {!smallScreen
						? 'opacity-0 group-hover:opacity-100'
						: ''}"
				>
					{#if displayModel}
						<span>{displayModel}</span>
					{/if}
					{#if onResend}
						<button
							class="btn rounded px-1 btn-ghost btn-xs disabled:cursor-not-allowed disabled:opacity-50"
							onclick={onResend}
							disabled={busy}
							title="Resend"
						>
							<IconRotateCcw class="h-3.5 w-3.5" />
						</button>
					{/if}
					{#if status === 'idle'}
						<button
							class="btn rounded px-1 btn-ghost btn-xs"
							onclick={() => speak(content)}
							title="Read aloud"
						>
							<IconVolume2 class="h-3.5 w-3.5" />
						</button>
					{:else if status === 'loading'}
						<span class="animate-pulse text-xs text-muted-foreground/60">Preparing audio…</span>
					{:else if status === 'playing'}
						<button class="btn rounded px-1 btn-ghost btn-xs" onclick={stop} title="Stop">
							<IconSquare class="h-3.5 w-3.5" />
						</button>
					{/if}
				</div>
			{/if}
			{#if warnings.length > 0}
				<div class="mt-3 space-y-1.5">
					{#each warnings as w, i (i)}
						<div
							class="flex items-center gap-3 rounded-lg border border-warning/30 bg-warning/10 px-4 py-2.5 text-xs text-warning"
						>
							<IconCircleAlert class="h-4 w-4 shrink-0" />
							<span class="flex-1">{w}</span>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</div>
