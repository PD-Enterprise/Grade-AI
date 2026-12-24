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
 *
 * Delta text is coalesced: incoming deltas accumulate in a pending buffer
 * delivered through `onDelta` at most once per animation frame (with a
 * `setTimeout` fallback where `requestAnimationFrame` is unavailable), so a
 * fast stream cannot force a page-state update — and a streaming-message
 * markdown re-parse — per chunk. The pending buffer is flushed synchronously
 * before any activity/warning/done/error callback, and again before the
 * returned promise settles on stream end or failure (abort included), so
 * callers always observe complete text in page state at terminal points.
 * Any scheduled frame is cancelled on those terminal paths.
 */
export async function streamChat(
	request: StreamChatRequest,
	signal: AbortSignal,
	callbacks: StreamChatCallbacks
): Promise<StreamChatOutcome> {
	// Pending-delta coalescing state, scoped to this invocation.
	let pendingDelta = '';
	let scheduledFrame: number | null = null;
	let scheduledTimeout: ReturnType<typeof setTimeout> | null = null;
	const hasAnimationFrame = typeof requestAnimationFrame === 'function';

	function deliverPendingDelta() {
		if (pendingDelta === '') return;
		const delta = pendingDelta;
		pendingDelta = '';
		callbacks.onDelta?.(delta);
	}

	function cancelScheduledFlush() {
		if (scheduledFrame !== null) {
			cancelAnimationFrame(scheduledFrame);
			scheduledFrame = null;
		}
		if (scheduledTimeout !== null) {
			clearTimeout(scheduledTimeout);
			scheduledTimeout = null;
		}
	}

	function flushPendingDelta() {
		cancelScheduledFlush();
		deliverPendingDelta();
	}

	function flushOnFrame() {
		scheduledFrame = null;
		scheduledTimeout = null;
		deliverPendingDelta();
	}

	function scheduleFlush() {
		if (scheduledFrame !== null || scheduledTimeout !== null) return;
		if (hasAnimationFrame) scheduledFrame = requestAnimationFrame(flushOnFrame);
		else scheduledTimeout = setTimeout(flushOnFrame, 16);
	}

	try {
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
						pendingDelta += json.delta;
						scheduleFlush();
					}

					if (json.type === 'thinking') {
						flushPendingDelta();
						callbacks.onActivity?.('Thinking...');
					}

					if (json.type === 'tool' && isRecord(json.tool)) {
						flushPendingDelta();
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
						flushPendingDelta();
						receivedDone = true;
						callbacks.onDone?.();
					}

					if (json.type === 'warning' && typeof json.message === 'string' && json.message !== '') {
						flushPendingDelta();
						callbacks.onWarning?.(json.message);
					}

					if (json.type === 'error') {
						flushPendingDelta();
						callbacks.onError?.();
					}
				} catch (err) {
					console.error('JSON parse error:', err, line);
				}
			}
		}

		flushPendingDelta();
		return receivedDone ? { kind: 'done' } : { kind: 'ended-without-done' };
	} catch (err) {
		flushPendingDelta();
		throw err;
	} finally {
		cancelScheduledFlush();
	}
}
