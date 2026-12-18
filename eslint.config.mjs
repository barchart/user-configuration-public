export default [
	{
		ignores: [ 'packages/sdk-js/example/example.js' ]
	},
	{
		files: [ 'packages/sdk-js/**/*.js' ],
		rules: {
			'no-debugger': 'error',
			'no-duplicate-case': 'error',
			'no-dupe-keys': 'error',
			'no-undef': 'error',
			'no-unreachable': 'error',
			'semi': [ 'error', 'always' ]
		}
	},
	{
		files: [ 'packages/sdk-js/example/js/**/*.js' ],
		languageOptions: {
			globals: {
				$: 'readonly',
				console: 'readonly',
				document: 'readonly',
				ko: 'readonly'
			}
		}
	}
];
