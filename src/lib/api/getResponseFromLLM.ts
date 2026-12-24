import type { promptBody } from '$lib/types';
import config from '$lib/utils/apiConfig';

export async function getResponseFromLLM(
	promptBody: promptBody,
	cookie?: string,
	origin?: string,
	signal?: AbortSignal
) {
	const headers: Record<string, string> = { 'Content-Type': 'application/json' };
	if (cookie) {
		headers['Cookie'] = cookie;
	}
	if (origin) {
		headers['Origin'] = origin;
	}

	const response = await fetch(`${config.apiUrl}/grade-ai/chat`, {
		method: 'POST',
		headers,
		body: JSON.stringify(promptBody),
		signal
	});

	return response;
}
