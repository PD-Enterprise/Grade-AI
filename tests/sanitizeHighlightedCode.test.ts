import { describe, expect, test } from 'bun:test';
import { sanitizeHighlightedCode } from '../src/lib/utils/sanitizeHighlightedCode';

describe('sanitizeHighlightedCode', () => {
	test('preserves hljs span classes', () => {
		const input = '<span class="hljs-keyword">const</span> x';
		expect(sanitizeHighlightedCode(input)).toBe(input);
	});

	test('strips event handler attributes from hljs spans', () => {
		const input = '<span class="hljs-keyword" onmouseover=alert(1)>hover</span>';
		const output = sanitizeHighlightedCode(input);
		expect(output).not.toContain('onmouseover');
		expect(output).not.toContain('alert(1)');
		expect(output).toContain('<span class="hljs-keyword">hover</span>');
	});

	test('strips script tags and other dangerous markup', () => {
		const input =
			'<span class="hljs-string">ok</span><script>alert(1)</script><img src=x onerror=alert(1)>';
		const output = sanitizeHighlightedCode(input);
		expect(output).not.toContain('<script');
		expect(output).not.toContain('<img');
		expect(output).not.toContain('onerror');
		expect(output).toContain('<span class="hljs-string">ok</span>');
	});

	test('allows only hljs class tokens', () => {
		const input = '<span class="hljs-keyword other" onclick="x()">x</span>';
		const output = sanitizeHighlightedCode(input);
		expect(output).not.toContain('onclick');
		expect(output).not.toContain('other');
		expect(output).toContain('hljs-keyword');
	});

	test('strips style, href, src, data attributes', () => {
		const input =
			'<span class="hljs-title" style="color:red" data-x="1">t</span><a href="javascript:1">a</a>';
		const output = sanitizeHighlightedCode(input);
		expect(output).not.toContain('style');
		expect(output).not.toContain('data-x');
		expect(output).not.toContain('href');
		expect(output).not.toContain('<a');
		expect(output).toContain('<span class="hljs-title">t</span>');
	});

	test('keeps plain text content', () => {
		expect(sanitizeHighlightedCode('plain &lt; text')).toBe('plain &lt; text');
	});
});
