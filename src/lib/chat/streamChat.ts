import type { promptBody } from '$lib/types';

export interface StreamChatRequest {
	slug: string;
	body: promptBody;
}

export interface StreamChatCallbacks {
	onDelta?: (delta: string) => void;
	onActivity?: (activity: string) => void;
	onWarning?: (message: string) => void;
	onDone?: () => void;
	onError?: () => void;
}

export type StreamChatOutcome =
	| { kind: 'done' }
	| { kind: 'ended-without-done' }
	| { kind: 'missing-body' };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

/**
 * Browser-only NDJSON streaming helper. Performs the POST and the line loop;
 * the caller owns the abort signal (and any timeout/stop semantics) and all
 * page state, updated through the callbacks. Fetch/read failures (including
 * abort) propagate to the caller. The helper formats thinking/tool activity
 * strings; the generic error-event copy stays with the caller via `onError`.
 */
export async function streamChat(
	request: StreamChatRequest,
	signal: AbortSignal,
	callbacks: StreamChatCallbacks
): Promise<StreamChatOutcome> {
	const response = await fetch(`/chat/${request.slug}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		signal,
		body: JSON.stringify(request.body)
	});

	if (!response.body) return { kind: 'missing-body' };

	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let buffer = '';
	let receivedDone = false;

	while (true) {
		const { done, value } = await reader.read();
		if (done) break;

		buffer += decoder.decode(value, { stream: true });

		const lines = buffer.split('\n');
		buffer = lines.pop() || '';

		for (const line of lines) {
			if (!line.trim()) continue;

			try {
				const json: unknown = JSON.parse(line);
				if (!isRecord(json)) continue;

				if (json.type === 'delta' && typeof json.delta === 'string' && json.delta !== '') {
					callbacks.onDelta?.(json.delta);
				}

				if (json.type === 'thinking') {
					callbacks.onActivity?.('Thinking...');
				}

				if (json.type === 'tool' && isRecord(json.tool)) {
					const tool = json.tool;
					const name = typeof tool.name === 'string' && tool.name !== '' ? tool.name : 'tool';
					if (tool.status === 'completed') {
						callbacks.onActivity?.(`Done using tool: ${name}`);
					} else if (tool.status === 'failed') {
						callbacks.onActivity?.(`Tool failed: ${name}`);
					} else {
						callbacks.onActivity?.(`Using tool: ${name}...`);
					}
				}

				if (json.type === 'done') {
					receivedDone = true;
					callbacks.onDone?.();
				}

				if (json.type === 'warning' && typeof json.message === 'string' && json.message !== '') {
					callbacks.onWarning?.(json.message);
				}

				if (json.type === 'error') {
					callbacks.onError?.();
				}
			} catch (err) {
				console.error('JSON parse error:', err, line);
			}
		}
	}

	return receivedDone ? { kind: 'done' } : { kind: 'ended-without-done' };
}
