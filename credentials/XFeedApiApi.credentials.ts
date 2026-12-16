import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class XFeedApiApi implements ICredentialType {
	name = 'xFeedApiApi';

	displayName = 'XFeedAPI API';

	icon: Icon = {
		light: 'file:../nodes/XFeedApi/xfeedapi.svg',
		dark: 'file:../nodes/XFeedApi/xfeedapi.dark.svg',
	};

	documentationUrl = 'https://xfeedapi.com/docs';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			placeholder: 'xf_...',
			description:
				'Your XFeedAPI key (starts with xf_). Create and manage keys at https://xfeedapi.com/dashboard/keys.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-Key': '={{$credentials.apiKey}}',
			},
		},
	};

	// XFeedAPI has no dedicated account endpoint, so the test reads the public
	// @xfeedapi profile (one profile lookup, billed like any user/info call).
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.xfeedapi.com',
			url: '/twitter/user/info',
			qs: { userName: 'xfeedapi' },
			method: 'GET',
		},
	};
}
