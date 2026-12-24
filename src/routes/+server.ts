import { updateUserAcademicLevel } from '$lib/api/updateUserAcademicLevel.js';
import { returnJson } from '$lib/utils/returnJson.js';

export async function POST({ request, url }) {
	const body = await request.json();
	const cookie = request.headers.get('cookie') || '';

	const [success, error, message, data, errDetail] = await updateUserAcademicLevel(
		body.academicLevel,
		cookie,
		url.origin
	);

	if (error || !success) {
		return returnJson(500, message, null, errDetail);
	}
	return returnJson(200, message, data, null);
}
