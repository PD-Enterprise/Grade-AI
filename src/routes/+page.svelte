<script lang="ts">
	import IconPanelLeft from '~icons/lucide/panel-left';
	import { onMount } from 'svelte';

	import {
		currentModel,
		defaultMode,
		modelList,
		modelsLoading,
		userData,
		isAuthenticated,
		threads,
		pageLoading,
		sidebarStatus
	} from '$lib/stores/store.svelte';
	import {
		createThread,
		createUserMessage,
		createAssistantMessage,
		addMessage,
		saveThread,
		loadDraft,
		saveDraft,
		clearDraft,
		NEW_THREAD_DRAFT_ID
	} from '$lib/threads';
	import { generateTitle } from '$lib/utils/generateTempTitle';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ChatComposer from './components/ChatComposer.svelte';
	import Onboarding from './components/onboarding.svelte';
	import ModelSelector from './components/ModelSelector.svelte';
	import { Blobatar } from '@blobatar/svelte';

	let prompt: string = $state('');
	// Plain (non-reactive) guard: the persist effect must not save the initial
	// empty `prompt` over the stored home draft before `onMount` loads it.
	let draftLoaded = false;
	let mounted: boolean = $state(false);

	// Persist the home composer draft under the reserved new-thread id.
	// Saving '' removes the key. `prompt` is read before the guard on purpose:
	// an early return before reading it would leave this effect unsubscribed
	// to `prompt`, so typing would never re-trigger the save.
	$effect(() => {
		const value = prompt;
		if (!draftLoaded) return;
		saveDraft(NEW_THREAD_DRAFT_ID, value);
	});

	async function sendMessage() {
		if (!prompt.trim()) return;

		if (!currentModel.value && modelList.values.length > 0) {
			currentModel.value = modelList.values[0].modelName;
		}
		const model = modelList.values.find((m) => m.modelName === currentModel.value);
		if (!model) return;

		const threadId = crypto.randomUUID();
		const title = generateTitle(prompt);
		const thread = createThread(threadId, title, defaultMode.value);
		const userMsg = createUserMessage(threadId, prompt, model.modelString, model.providerName);
		const aiMsg = createAssistantMessage(threadId, model.modelString, model.providerName);
		addMessage(userMsg);
		addMessage(aiMsg);
		threads.values.unshift(thread);
		saveThread(thread);

		// The prompt now belongs to the created thread (under its own id);
		// the home draft does not carry over to it or back to the home box.
		clearDraft(NEW_THREAD_DRAFT_ID);
		prompt = '';

		goto(resolve(`/chat/${threadId}`));
	}

	onMount(async () => {
		prompt = loadDraft(NEW_THREAD_DRAFT_ID);
		draftLoaded = true;
		mounted = true;
		pageLoading.value = false;
	});
</script>

<svelte:head>
	<title>Grade AI</title>
</svelte:head>

<div class="relative flex flex-1 flex-col overflow-y-scroll bg-background">
	<div class="flex items-center gap-1 px-3 py-2">
		{#if !sidebarStatus.value}
			<button
				onclick={() => (sidebarStatus.value = true)}
				class="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
				aria-label="Open sidebar"
			>
				<IconPanelLeft class="h-4 w-4" />
			</button>
		{/if}
		{#if modelsLoading.value}
			<div class="h-7 w-24 animate-pulse rounded-full bg-secondary"></div>
		{:else}
			<ModelSelector align="left" />
		{/if}
	</div>
	<div class="flex flex-1 flex-col items-center justify-center px-4 pb-20">
		<div class="flex w-full max-w-2xl min-w-[320px] flex-col gap-6">
			<div
				class={`logo-and-title flex flex-col gap-3 text-center transition-all duration-700 ${mounted ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'}`}
			>
				<p class="text-3xl font-semibold tracking-tight text-muted-foreground">
					Hello {userData.value.name}
				</p>
				<p class="text-4xl">How can I help you learn today?</p>
			</div>

			<div
				class={`relative z-10 transition-all delay-100 duration-700 ${mounted ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'}`}
			>
				<ChatComposer
					bind:value={prompt}
					mode={defaultMode.value}
					onModeChange={(newMode) => {
						defaultMode.value = newMode;
					}}
					onSend={sendMessage}
					showModeToggle={!modelsLoading.value}
					placeholder="Ask anything..."
					autofocus
				/>
			</div>

			<div
				class={`grid grid-cols-2 gap-4 transition-all delay-200 duration-700 ${mounted ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'}`}
			>
				<div class="rounded-xl border border-border/50 bg-card/50 p-4">
					<div class="mb-2 flex items-center gap-2">
						<Blobatar name="Direct" size={35} />
						<h3 class="text-sm font-medium">Direct Answers</h3>
					</div>
					<p class="mt-1 text-xs text-muted-foreground">Get instant responses from AI models</p>
				</div>
				<div class="rounded-xl border border-border/50 bg-card/50 p-4">
					<div class="mb-2 flex items-center gap-2">
						<Blobatar name="Socratic" size={35} />
						<h3 class="text-sm font-medium">Socratic Learning</h3>
					</div>
					<p class="mt-1 text-xs text-muted-foreground">Learn through guided questions</p>
				</div>
			</div>
		</div>
	</div>
</div>

{#if isAuthenticated.value && !userData.value.academicLevel}
	<Onboarding />
{/if}
