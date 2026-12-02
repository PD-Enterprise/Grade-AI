<script lang="ts">
	import { sanitizeHighlightedCode } from '$lib/utils/sanitizeHighlightedCode';

	interface Props {
		lang: string;
		text: string;
	}
	const { lang, text }: Props = $props();

	const sanitized = $derived(sanitizeHighlightedCode(text));
</script>

<!-- eslint-disable-next-line svelte/no-at-html-tags -->
<pre class="hljs {lang}"><code>{@html sanitized}</code></pre>
