<script lang="ts">
	import IconArrowUp from '~icons/ic/baseline-arrow-upward';
	import IconStop from '~icons/ic/baseline-stop';
	import type { Snippet } from 'svelte';
	import { handleKeyDown } from '../utils/sendMessageKeyboard';
	import { grow } from '../utils/growTextbox';

	type ChatMode = 'direct' | 'socratic';

	interface Props {
		value: string;
		mode?: ChatMode;
		onModeChange?: (mode: ChatMode) => void;
		onSend: () => void;
		streaming?: boolean;
		onStop?: () => void;
		showModeToggle?: boolean;
		placeholder?: string;
		id?: string;
		autofocus?: boolean;
		leftActions?: Snippet;
	}

	let {
		value = $bindable(''),
		mode = undefined,
		onModeChange,
		onSend,
		streaming = false,
		onStop,
		showModeToggle = true,
		placeholder = '',
		id = 'input-element',
		autofocus = false,
		leftActions
	}: Props = $props();
</script>

<div
	class="flex flex-col gap-1 rounded-2xl border border-border bg-card/80 p-1.5 shadow-lg shadow-black/20 backdrop-blur-md transition-colors focus-within:border-primary/50"
>
	<!-- svelte-ignore a11y_autofocus -->
	<textarea
		bind:value
		use:grow={{ value }}
		onkeydown={(e) => handleKeyDown(e, onSend)}
		{placeholder}
		rows="1"
		class="max-h-[200px] min-h-[24px] w-full resize-none overflow-hidden border-none bg-transparent px-1 py-1 text-base leading-relaxed text-foreground placeholder:text-muted-foreground/40 focus:ring-0 focus:outline-none"
		{id}
		{autofocus}
	></textarea>
	<div class="flex items-center justify-between">
		<div class="flex items-center gap-1.5">
			{@render leftActions?.()}
		</div>
		<div class="flex items-center gap-1.5">
			{#if showModeToggle && mode && onModeChange}
				<div class="relative flex rounded-full bg-secondary p-0.5">
					<div
						class="absolute top-0.5 bottom-0.5 w-[calc(50%-2px)] rounded-full bg-card-foreground/10 transition-all duration-300 ease-in-out"
						style="left: {mode === 'direct' ? '2px' : 'calc(50%)'}"
					></div>
					<button
						class="relative z-10 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-200"
						class:text-foreground={mode === 'direct'}
						class:text-muted-foreground={mode !== 'direct'}
						onclick={() => onModeChange?.('direct')}>Direct</button
					>
					<button
						class="relative z-10 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors duration-200"
						class:text-foreground={mode === 'socratic'}
						class:text-muted-foreground={mode !== 'socratic'}
						onclick={() => onModeChange?.('socratic')}>Socratic</button
					>
				</div>
			{/if}
			{#if streaming && onStop}
				<button
					onclick={onStop}
					class="text-primary-foreground flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary transition-all hover:bg-primary/90 active:scale-95"
					aria-label="Stop generating"
				>
					<IconStop class="h-4 w-4" />
				</button>
			{:else}
				<button
					onclick={onSend}
					disabled={!value.trim()}
					class="text-primary-foreground flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary transition-all hover:bg-primary/90 active:scale-95 disabled:cursor-not-allowed disabled:bg-primary/20 disabled:opacity-50"
					id="send-message-button"
					aria-label="Send message"
				>
					<IconArrowUp class="h-4 w-4" />
				</button>
			{/if}
		</div>
	</div>
</div>

<style>
	textarea {
		-ms-overflow-style: none;
		scrollbar-width: none;
	}
</style>
