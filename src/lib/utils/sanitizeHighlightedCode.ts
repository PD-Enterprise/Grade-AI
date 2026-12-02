import DOMPurify from 'isomorphic-dompurify';

const HLJS_CLASS_RE = /^hljs(-[a-z0-9_-]+)?$/i;
let hookRegistered = false;
let sanitizingHighlightedCode = false;

function ensureHook() {
	if (hookRegistered) return;
	DOMPurify.addHook('uponSanitizeAttribute', (_node, data) => {
		if (!sanitizingHighlightedCode || data.attrName !== 'class') return;
		const allowed = data.attrValue.split(/\s+/).filter((token) => HLJS_CLASS_RE.test(token));
		data.attrValue = allowed.join(' ');
		if (!data.attrValue) {
			data.keepAttr = false;
		}
	});
	hookRegistered = true;
}

export function sanitizeHighlightedCode(html: string): string {
	ensureHook();
	sanitizingHighlightedCode = true;
	try {
		return DOMPurify.sanitize(html, {
			ALLOWED_TAGS: ['span'],
			ALLOWED_ATTR: ['class'],
			ALLOW_DATA_ATTR: false,
			ALLOW_ARIA_ATTR: false,
			KEEP_CONTENT: true
		});
	} finally {
		sanitizingHighlightedCode = false;
	}
}
