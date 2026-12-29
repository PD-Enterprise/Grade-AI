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
 * Words only parses `$...$` / `$$...$$` math, but models (notably the default
 * Cloudflare Llama) often emit `\(...\)` / `\[...\]` — the delimiters the old
 * marked-katex stack accepted. Left alone, Words renders those as literal
 * `(...)` / `[ \frac{...} ]` text. Rewrite them to dollar delimiters before
 * rendering so existing threads and future replies both display as math.
 * Fenced code blocks and inline code spans are left untouched.
 */
function convertMathDelimiters(text: string): string {
	let out = text
		// \[...\] display math (may span lines; Words rejects blank lines inside
		// a $$ block, and TeX ignores the extra whitespace anyway)
		.replace(/\\\[([\s\S]*?)\\\]/g, (_match, body: string) =>
			`$$${body.trim().replace(/\n\s*\n/g, '\n')}$$`
		)
		// \(...\) inline math (single paragraph only)
		.replace(/\\\(([\s\S]*?)\\\)/g, (match, body: string) =>
			/\n\s*\n/.test(body) ? match : `$${body.trim()}$`
		);
	// Unclosed \[ while streaming: open a $$ block so the partial formula
	// renders as it arrives instead of literal text.
	const openDisplay = out.indexOf('\\[');
	if (openDisplay !== -1) {
		out = `${out.slice(0, openDisplay)}$$${out.slice(openDisplay + 2)}`;
	}
	// Words rejects `$ ... $` (space just inside a single-$ delimiter).
	// Trim the edge whitespace of such pairs; the (?!\d) guard keeps currency
	// pairs like "$5 and $10" as text, matching Words' own rule.
	out = out.replace(
		/(?<!\\)(?<!\$)\$(?!\$)([^$\n]+?)(?<!\$)\$(?!\$)(?!\d)/g,
		(match, body: string) => {
			const trimmed = body.trim();
			return trimmed && trimmed !== body ? `$${trimmed}$` : match;
		}
	);
	return out;
}

export function normalizeMathDelimiters(source: string): string {
	if (!source.includes('\\(') && !source.includes('\\[') && !source.includes('$')) {
		return source;
	}
	const fenceRe = /```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)/g;
	let out = '';
	let lastIndex = 0;
	for (const fence of source.matchAll(fenceRe)) {
		const text = source.slice(lastIndex, fence.index);
		out += text
			.split(/(`[^`\n]*`)/g)
			.map((part, i) => (i % 2 === 1 ? part : convertMathDelimiters(part)))
			.join('');
		out += fence[0];
		lastIndex = fence.index + fence[0].length;
	}
	const tail = source.slice(lastIndex);
	out += tail
		.split(/(`[^`\n]*`)/g)
		.map((part, i) => (i % 2 === 1 ? part : convertMathDelimiters(part)))
		.join('');
	return out;
}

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
