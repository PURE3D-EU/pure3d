import { pb } from '$lib/database/client';

export function loadEditionAudiences() {
	return pb.collection('keywords').getFullList({
		filter: 'name = "audience"',
		fields: 'id,name,value',
		sort: 'value',
		requestKey: null
	});
}

export function audienceKey(value: string) {
	return value.trim().toLowerCase();
}
