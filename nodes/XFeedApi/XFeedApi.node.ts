import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type IHttpRequestOptions,
	type INodeExecutionData,
	type INodeProperties,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';

const BASE_URL = 'https://api.xfeedapi.com';
const MAX_TWEET_IDS = 50;

type OperationKey =
	| 'user:getProfile'
	| 'user:getTweets'
	| 'user:getFollowers'
	| 'tweet:search'
	| 'tweet:getByIds'
	| 'tweet:getReplies'
	| 'trend:get'
	| 'list:getTweets';

// Gateway path and the response field that holds the result array for each operation.
const ENDPOINTS: Record<OperationKey, { path: string; itemsPath: string[] | null; cursor: boolean }> = {
	'user:getProfile': { path: '/twitter/user/info', itemsPath: null, cursor: false },
	'user:getTweets': { path: '/twitter/user/last_tweets', itemsPath: ['data', 'tweets'], cursor: true },
	'user:getFollowers': { path: '/twitter/user/followers', itemsPath: ['followers'], cursor: true },
	'tweet:search': { path: '/twitter/tweet/advanced_search', itemsPath: ['tweets'], cursor: true },
	'tweet:getByIds': { path: '/twitter/tweets', itemsPath: ['tweets'], cursor: false },
	'tweet:getReplies': { path: '/twitter/tweet/replies', itemsPath: ['tweets'], cursor: true },
	'trend:get': { path: '/twitter/trends', itemsPath: ['trends'], cursor: false },
	'list:getTweets': { path: '/twitter/list/tweets', itemsPath: ['tweets'], cursor: true },
};

function parseIdList(raw: string): string[] {
	return raw
		.split(/[\s,]+/u)
		.map((entry) => entry.trim())
		.filter((entry) => entry.length > 0);
}

function stripAt(handle: string): string {
	return handle.trim().replace(/^@/u, '');
}

function readPath(source: IDataObject, path: string[]): unknown {
	let current: unknown = source;
	for (const key of path) {
		if (current === null || typeof current !== 'object') return undefined;
		current = (current as IDataObject)[key];
	}
	return current;
}

const userIdentifierFields: INodeProperties[] = [
	{
		displayName: 'Identify User By',
		name: 'userBy',
		type: 'options',
		options: [
			{ name: 'Username', value: 'userName' },
			{ name: 'User ID', value: 'userId' },
		],
		default: 'userName',
		displayOptions: {
			show: { resource: ['user'], operation: ['getTweets', 'getFollowers'] },
		},
	},
	{
		displayName: 'Username',
		name: 'userName',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'xfeedapi',
		description: 'X handle without the leading @',
		displayOptions: {
			show: { resource: ['user'], operation: ['getTweets', 'getFollowers'], userBy: ['userName'] },
		},
	},
	{
		displayName: 'User ID',
		name: 'userId',
		type: 'string',
		required: true,
		default: '',
		placeholder: '44196397',
		description: 'Numeric X user ID',
		displayOptions: {
			show: { resource: ['user'], operation: ['getTweets', 'getFollowers'], userBy: ['userId'] },
		},
	},
];

export class XFeedApi implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'XFeedAPI',
		name: 'xFeedApi',
		icon: {
			light: 'file:xfeedapi.svg',
			dark: 'file:xfeedapi.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Read public X (Twitter) profiles, timelines, advanced search, replies, followers, lists, and trends via XFeedAPI',
		defaults: {
			name: 'XFeedAPI',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'xFeedApiApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'List',
						value: 'list',
						description: 'Public X List timelines',
					},
					{
						name: 'Trend',
						value: 'trend',
						description: 'Current trending topics',
					},
					{
						name: 'Tweet',
						value: 'tweet',
						description: 'Advanced search, tweets by ID, and replies',
					},
					{
						name: 'User',
						value: 'user',
						description: 'Profiles, timelines, and followers',
					},
				],
				default: 'tweet',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['user'] } },
				options: [
					{
						name: 'Get Followers',
						value: 'getFollowers',
						action: 'Get user followers',
						description: 'List accounts following a user (GET /twitter/user/followers)',
					},
					{
						name: 'Get Profile',
						value: 'getProfile',
						action: 'Get user profile',
						description: 'Profile metadata and follower counts by handle (GET /twitter/user/info)',
					},
					{
						name: 'Get Tweets',
						value: 'getTweets',
						action: 'Get user tweets',
						description: 'Latest tweets from a user timeline (GET /twitter/user/last_tweets)',
					},
				],
				default: 'getProfile',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['tweet'] } },
				options: [
					{
						name: 'Get Many by IDs',
						value: 'getByIds',
						action: 'Get many tweets',
						description: 'Hydrate up to 50 tweets by ID (GET /twitter/tweets)',
					},
					{
						name: 'Get Replies',
						value: 'getReplies',
						action: 'Get tweet replies',
						description: 'Direct replies to a tweet (GET /twitter/tweet/replies)',
					},
					{
						name: 'Search',
						value: 'search',
						action: 'Search tweets',
						description:
							'Advanced search with X query syntax (GET /twitter/tweet/advanced_search)',
					},
				],
				default: 'search',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['trend'] } },
				options: [
					{
						name: 'Get',
						value: 'get',
						action: 'Get trending topics',
						description: 'Current trending topics by tab (GET /twitter/trends)',
					},
				],
				default: 'get',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['list'] } },
				options: [
					{
						name: 'Get Tweets',
						value: 'getTweets',
						action: 'Get list tweets',
						description: 'Recent tweets from members of an X List (GET /twitter/list/tweets)',
					},
				],
				default: 'getTweets',
			},

			// user:getProfile
			{
				displayName: 'Username',
				name: 'profileUserName',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'xfeedapi',
				description: 'X handle without the leading @',
				displayOptions: { show: { resource: ['user'], operation: ['getProfile'] } },
			},

			// user:getTweets, user:getFollowers
			...userIdentifierFields,

			// tweet:search
			{
				displayName: 'Query',
				name: 'query',
				type: 'string',
				required: true,
				default: '',
				placeholder: '"n8n" lang:en -is:retweet',
				description:
					'X advanced search query. Supports operators such as from:, lang:, min_faves:, since:, OR, and quoted phrases.',
				displayOptions: { show: { resource: ['tweet'], operation: ['search'] } },
			},
			{
				displayName: 'Query Type',
				name: 'queryType',
				type: 'options',
				required: true,
				options: [
					{ name: 'Latest', value: 'Latest' },
					{ name: 'Top', value: 'Top' },
				],
				default: 'Latest',
				description: 'Result ranking mode',
				displayOptions: { show: { resource: ['tweet'], operation: ['search'] } },
			},

			// tweet:getByIds
			{
				displayName: 'Tweet IDs',
				name: 'tweetIds',
				type: 'string',
				required: true,
				default: '',
				placeholder: '1891234567890123456, 1891234567890123457',
				description: 'Comma- or newline-separated tweet IDs (up to 50)',
				displayOptions: { show: { resource: ['tweet'], operation: ['getByIds'] } },
			},

			// tweet:getReplies
			{
				displayName: 'Tweet ID',
				name: 'tweetId',
				type: 'string',
				required: true,
				default: '',
				placeholder: '1891234567890123456',
				description: 'Numeric ID of the focal tweet',
				displayOptions: { show: { resource: ['tweet'], operation: ['getReplies'] } },
			},

			// trend:get
			{
				displayName: 'Tab',
				name: 'tab',
				type: 'options',
				required: true,
				options: [
					{ name: 'Entertainment', value: 'entertainment' },
					{ name: 'News', value: 'news' },
					{ name: 'Sports', value: 'sports' },
					{ name: 'Trending', value: 'trending' },
				],
				default: 'trending',
				description: 'Trend category',
				displayOptions: { show: { resource: ['trend'], operation: ['get'] } },
			},

			// list:getTweets
			{
				displayName: 'List ID',
				name: 'listId',
				type: 'string',
				required: true,
				default: '',
				placeholder: '1234567890',
				description: 'Numeric X List ID',
				displayOptions: { show: { resource: ['list'], operation: ['getTweets'] } },
			},

			// Optional parameters
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Cursor',
						name: 'cursor',
						type: 'string',
						default: '',
						description:
							'Pagination cursor from next_cursor of the previous page. Applies to timelines, search, replies, followers, and list tweets.',
					},
					{
						displayName: 'Fresh',
						name: 'fresh',
						type: 'boolean',
						default: false,
						description:
							'Whether to skip the gateway cache and pull live data. Cached responses return X-Cache: HIT and cost 50% of base credits.',
					},
					{
						displayName: 'Include Replies',
						name: 'includeReplies',
						type: 'boolean',
						default: false,
						description:
							'Whether to include replies. Applies to User → Get Tweets and List → Get Tweets.',
					},
					{
						displayName: 'Page Size',
						name: 'pageSize',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 100 },
						default: 20,
						description:
							'Maximum items per page (1 to 100). Applies to Tweet → Search and User → Get Followers.',
					},
					{
						displayName: 'Reply Sort',
						name: 'replySort',
						type: 'options',
						options: [
							{ name: 'Latest', value: 'Latest' },
							{ name: 'Likes', value: 'Likes' },
							{ name: 'Recency', value: 'Recency' },
							{ name: 'Relevance', value: 'Relevance' },
						],
						default: 'Recency',
						description: 'Reply sort order. Applies to Tweet → Get Replies.',
					},
					{
						displayName: 'Since Time',
						name: 'sinceTime',
						type: 'number',
						default: 0,
						description:
							'Lower bound Unix timestamp in seconds (inclusive). Applies to timelines, search, replies, and list tweets.',
					},
					{
						displayName: 'Split Into Items',
						name: 'splitItems',
						type: 'boolean',
						default: false,
						description:
							'Whether to output one item per tweet, user, or trend instead of the raw response envelope',
					},
					{
						displayName: 'Until Time',
						name: 'untilTime',
						type: 'number',
						default: 0,
						description:
							'Upper bound Unix timestamp in seconds (inclusive). Applies to timelines, search, replies, and list tweets.',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const key = `${resource}:${operation}` as OperationKey;
				const endpoint = ENDPOINTS[key];
				if (!endpoint) {
					throw new NodeOperationError(
						this.getNode(),
						`Unsupported resource/operation: ${resource}/${operation}`,
						{ itemIndex: i },
					);
				}

				const options = this.getNodeParameter('options', i, {}) as IDataObject;
				const qs: IDataObject = {};

				if (key === 'user:getProfile') {
					const userName = stripAt(this.getNodeParameter('profileUserName', i) as string);
					if (!userName) {
						throw new NodeOperationError(this.getNode(), 'Username must not be empty', {
							itemIndex: i,
						});
					}
					qs.userName = userName;
				} else if (key === 'user:getTweets' || key === 'user:getFollowers') {
					const userBy = this.getNodeParameter('userBy', i) as string;
					const value =
						userBy === 'userId'
							? (this.getNodeParameter('userId', i) as string).trim()
							: stripAt(this.getNodeParameter('userName', i) as string);
					if (!value) {
						throw new NodeOperationError(this.getNode(), 'Username or User ID must not be empty', {
							itemIndex: i,
						});
					}
					qs[userBy] = value;
				} else if (key === 'tweet:search') {
					const query = (this.getNodeParameter('query', i) as string).trim();
					if (!query) {
						throw new NodeOperationError(this.getNode(), 'Query must not be empty', {
							itemIndex: i,
						});
					}
					qs.query = query;
					qs.queryType = this.getNodeParameter('queryType', i) as string;
				} else if (key === 'tweet:getByIds') {
					const ids = parseIdList(this.getNodeParameter('tweetIds', i) as string);
					if (ids.length === 0) {
						throw new NodeOperationError(this.getNode(), 'Provide at least 1 tweet ID', {
							itemIndex: i,
						});
					}
					if (ids.length > MAX_TWEET_IDS) {
						throw new NodeOperationError(
							this.getNode(),
							`Get Many by IDs accepts at most ${MAX_TWEET_IDS} tweet IDs per request (received ${ids.length})`,
							{ itemIndex: i },
						);
					}
					qs.tweet_ids = ids.join(',');
				} else if (key === 'tweet:getReplies') {
					const tweetId = (this.getNodeParameter('tweetId', i) as string).trim();
					if (!tweetId) {
						throw new NodeOperationError(this.getNode(), 'Tweet ID must not be empty', {
							itemIndex: i,
						});
					}
					qs.tweetId = tweetId;
					if (options.replySort) qs.queryType = options.replySort;
				} else if (key === 'trend:get') {
					qs.tab = this.getNodeParameter('tab', i) as string;
				} else if (key === 'list:getTweets') {
					const listId = (this.getNodeParameter('listId', i) as string).trim();
					if (!listId) {
						throw new NodeOperationError(this.getNode(), 'List ID must not be empty', {
							itemIndex: i,
						});
					}
					qs.listId = listId;
				}

				const supportsTimeWindow = [
					'user:getTweets',
					'tweet:search',
					'tweet:getReplies',
					'list:getTweets',
				].includes(key);
				if (supportsTimeWindow) {
					if (typeof options.sinceTime === 'number' && options.sinceTime > 0) {
						qs.sinceTime = Math.floor(options.sinceTime);
					}
					if (typeof options.untilTime === 'number' && options.untilTime > 0) {
						qs.untilTime = Math.floor(options.untilTime);
					}
				}
				if (
					(key === 'user:getTweets' || key === 'list:getTweets') &&
					options.includeReplies === true
				) {
					qs.includeReplies = 'true';
				}
				if (
					(key === 'tweet:search' || key === 'user:getFollowers') &&
					typeof options.pageSize === 'number'
				) {
					qs.pageSize = options.pageSize;
				}
				if (endpoint.cursor && typeof options.cursor === 'string' && options.cursor.trim()) {
					qs.cursor = options.cursor.trim();
				}
				if (options.fresh === true) {
					qs.fresh = 'true';
				}

				const request: IHttpRequestOptions = {
					method: 'GET',
					baseURL: BASE_URL,
					url: endpoint.path,
					qs,
					json: true,
				};

				const response = (await this.helpers.httpRequestWithAuthentication.call(
					this,
					'xFeedApiApi',
					request,
				)) as IDataObject;

				const entries = endpoint.itemsPath ? readPath(response, endpoint.itemsPath) : undefined;
				if (options.splitItems === true && Array.isArray(entries)) {
					for (const entry of entries) {
						returnData.push({
							json: entry as IDataObject,
							pairedItem: { item: i },
						});
					}
				} else {
					returnData.push({
						json: response,
						pairedItem: { item: i },
					});
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: error instanceof Error ? error.message : String(error),
						},
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error.message, { itemIndex: i });
				}
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
