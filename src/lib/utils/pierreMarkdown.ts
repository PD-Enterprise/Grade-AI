import {
	getHighlighterIfLoaded,
	getSharedHighlighter,
	tokenStyle,
	type DiffsHighlighter,
	type SupportedLanguages
} from '@pierre/diffs';
import { escapeHtml, type CodeHighlighterPlugin } from '@pierre/words/html';

const THEME = 'pierre-dark';
const PRELOAD_LANGS = [
	'typescript',
	'javascript',
	'python',
	'json',
	'bash',
	'html',
	'css',
	'markdown',
	'yaml',
	'rust',
	'go'
];
const PLAIN_LANGS = new Set(['', 'text', 'plaintext', 'txt']);

let sharedPromise: Promise<DiffsHighlighter> | null = null;
const loading = new Set<string>();
const failed = new Set<string>();
const listeners = new Set<() => void>();

function notifyReady() {
	for (const listener of listeners) listener();
}

/** Subscribe to newly loaded languages so mounted messages can refresh their code blocks. */
export function onHighlighterReady(callback: () => void): () => void {
	listeners.add(callback);
	return () => {
		listeners.delete(callback);
	};
}

async function loadLanguage(lang: string) {
	if (loading.has(lang) || failed.has(lang)) return;
	loading.add(lang);
	try {
		sharedPromise ??= getSharedHighlighter({
			themes: [THEME],
			langs: PRELOAD_LANGS as SupportedLanguages[],
			preferredHighlighter: 'shiki-js'
		});
		const highlighter = await sharedPromise;
		if (!highlighter.hasLoadedLanguages([lang])) {
			await highlighter.loadLanguages([lang]);
		}
		notifyReady();
	} catch {
		failed.add(lang);
	} finally {
		loading.delete(lang);
	}
}

// Eagerly create the shared highlighter with the common languages so that
// fences using those languages are highlighted on the first render.
void getSharedHighlighter({
	themes: [THEME],
	langs: PRELOAD_LANGS as SupportedLanguages[],
	preferredHighlighter: 'shiki-js'
})
	.then(() => {
		notifyReady();
	})
	.catch(() => {});

/**
 * Words code plugin backed by the `@pierre/diffs` shared highlighter.
 * Returns escaped HTML for the inside of `<code>`, or null for plain text
 * while a language is still loading (or when it cannot be loaded).
 */
export const diffsCodePlugin: CodeHighlighterPlugin = {
	highlight({ code, language }) {
		const lang = language.trim().toLowerCase();
		if (PLAIN_LANGS.has(lang)) return null;

		const highlighter = getHighlighterIfLoaded({
			theme: THEME,
			lang: lang as SupportedLanguages
		});
		if (!highlighter) {
			void loadLanguage(lang);
			return null;
		}

		try {
			const { tokens } = highlighter.codeToTokens(code, { lang, theme: THEME });
			return tokens
				.map((line) =>
					line
						.map((token) => {
							const text = escapeHtml(token.content);
							const style = tokenStyle(token);
							return style ? `<span style="${escapeHtml(style)}">${text}</span>` : text;
						})
						.join('')
				)
				.join('\n');
		} catch {
			return null;
		}
	}
};
