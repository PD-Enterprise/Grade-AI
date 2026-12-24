import { getResponseFromLLM } from '$lib/api/getResponseFromLLM';

export async function POST({ request, url }) {
	const body = await request.json();
	const cookie = request.headers.get('cookie') || '';

	let apiResponse: Response;
	try {
		// Forwarding `request.signal` cancels the upstream LLM call when the
		// browser stops the stream or disconnects, instead of letting it run
		// to completion unseen. A disconnect before upstream headers arrive
		// rejects the fetch with an abort error; the client is already gone,
		// so answer 499 (client closed request) rather than a server error.
		apiResponse = await getResponseFromLLM(body, cookie, url.origin, request.signal);
	} catch (error) {
		if (request.signal.aborted) return new Response(null, { status: 499 });
		throw error;
	}
	if (!apiResponse.ok) {
		return new Response(apiResponse.body, {
			status: apiResponse.status,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	return new Response(apiResponse.body, {
		headers: {
			'Content-Type': 'application/x-ndjson',
			'Cache-Control': 'no-cache',
			Connection: 'keep-alive'
		}
	});
}
