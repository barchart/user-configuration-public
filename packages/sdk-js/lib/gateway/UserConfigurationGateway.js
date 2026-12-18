import * as assert from '@barchart/common-js/lang/assert.js';
import Disposable from '@barchart/common-js/lang/Disposable.js';
import Enum from '@barchart/common-js/lang/Enum.js';

import EndpointBuilder from '@barchart/common-js/api/http/builders/EndpointBuilder.js';
import FailureReason from '@barchart/common-js/api/failures/FailureReason.js';
import FailureType from '@barchart/common-js/api/failures/FailureType.js';
import Gateway from '@barchart/common-js/api/http/Gateway.js';
import ProtocolType from '@barchart/common-js/api/http/definitions/ProtocolType.js';
import ErrorInterceptor from '@barchart/common-js/api/http/interceptors/ErrorInterceptor.js';
import RequestInterceptor from '@barchart/common-js/api/http/interceptors/RequestInterceptor.js';
import ResponseInterceptor from '@barchart/common-js/api/http/interceptors/ResponseInterceptor.js';
import VerbType from '@barchart/common-js/api/http/definitions/VerbType.js';

import Configuration from '../common/Configuration.js';
import JwtProvider from '../security/JwtProvider.js';

const REST_API_SECURE_PROTOCOL = 'https';
const REST_API_SECURE_PORT = 443;

/**
 * The **central component of the SDK**. It is responsible for connecting to Barchart's
 * User Preference Service.
 *
 * @public
 * @param {String} protocol - The protocol of the of the User Preference web service (either HTTP or HTTPS).
 * @param {String} host - The hostname of the User Preference web service.
 * @param {Number} port - The TCP port number of the User Preference web service.
 * @param {String} environment - A description of the environment we're connecting to.
 * @extends {Disposable}
 */
export default class UserConfigurationGateway extends Disposable {
	#environment;

	#started;
	#startPromise;

	#jwtProvider;

	#readConfigurationEndpoint;
	#writeConfigurationEndpoint;
	#metadataReadEndpoint;

	constructor(protocol, host, port, environment) {
		super();

		this.#environment = environment;

		this.#started = false;
		this.#startPromise = null;

		this.#jwtProvider = null;

		const requestInterceptor = RequestInterceptor.fromDelegate(async (options, endpoint) => {
			try {
				const token = await this.#jwtProvider.getToken();

				options.headers = options.headers || { };
				options.headers.Authorization = `Bearer ${token}`;

				return options;
			} catch {
				throw FailureReason.forRequest({ endpoint: endpoint })
					.addItem(FailureType.REQUEST_IDENTITY_FAILURE)
					.format();
			}
		});

		const protocolType = Enum.fromCode(ProtocolType, protocol.toUpperCase());

		this.#readConfigurationEndpoint = EndpointBuilder.for('read-user-preferences', 'read your preferences')
			.withVerb(VerbType.GET)
			.withProtocol(protocolType)
			.withHost(host)
			.withPort(port)
			.withPathBuilder((pb) =>
				pb.withLiteralParameter('version', 'v1')
					.withLiteralParameter('user', 'user')
			)
			.withRequestInterceptor(requestInterceptor)
			.withResponseInterceptor(ResponseInterceptor.DATA)
			.withErrorInterceptor(ErrorInterceptor.GENERAL)
			.endpoint;

		this.#writeConfigurationEndpoint = EndpointBuilder.for('write-user-preferences', 'save your preferences')
			.withVerb(VerbType.PUT)
			.withProtocol(protocolType)
			.withHost(host)
			.withPort(port)
			.withPathBuilder((pb) =>
				pb.withLiteralParameter('version', 'v1')
					.withLiteralParameter('user', 'user')
			)
			.withBody('user preference data')
			.withRequestInterceptor(requestInterceptor)
			.withErrorInterceptor(ErrorInterceptor.GENERAL)
			.endpoint;

		this.#metadataReadEndpoint = EndpointBuilder.for('read-service-metadata', 'check version of user preference service')
			.withVerb(VerbType.GET)
			.withProtocol(protocolType)
			.withHost(host)
			.withPort(port)
			.withPathBuilder((pb) =>
				pb.withLiteralParameter('version', 'v1')
					.withLiteralParameter('service', 'service')
			)
			.withRequestInterceptor(requestInterceptor)
			.withResponseInterceptor(ResponseInterceptor.DATA)
			.withErrorInterceptor(ErrorInterceptor.GENERAL)
			.endpoint;
	}

	/**
	 * A description of the environment (e.g. development, production, etc).
	 *
	 * @public
	 * @return {String}
	 */
	get environment() {
		return this.#environment;
	}

	/**
	 * Attempts to establish a connection to the backend. This function should be invoked
	 * immediately following instantiation. Once the resulting promise resolves, a
	 * connection has been established and other instance methods can be used.
	 *
	 * @public
	 * @async
	 * @param {JwtProvider} jwtProvider
	 * @returns {Promise<UserConfigurationGateway>}
	 */
	async connect(jwtProvider) {
		assert.argumentIsRequired(jwtProvider, 'jwtProvider', JwtProvider, 'JwtProvider');

		if (this.#startPromise === null) {
			this.#startPromise = (async () => {
				try {
					this.#started = true;

					this.#jwtProvider = jwtProvider;

					return this;
				} catch (error) {
					this.#started = false;
					this.#startPromise = null;

					this.#jwtProvider = null;

					throw error;
				}
			})();
		}

		return this.#startPromise;
	}

	/**
	 * Retrieves user preferences from the remote service (for the current user).
	 *
	 * @public
	 * @async
	 * @returns {Promise<Schema.UserConfiguration>}
	 */
	async readConfiguration() {
		this.#checkStart();

		return Gateway.invoke(this.#readConfigurationEndpoint);
	}

	/**
	 * Saves user preferences data to the remote service  (for the current user).
	 *
	 * @public
	 * @async
	 * @param {Schema.UserConfiguration} data
	 * @returns {Promise<Object>} The HTTP response.
	 */
	async writeConfiguration(data) {
		assert.argumentIsRequired(data, 'data', Object);

		this.#checkStart();

		return Gateway.invoke(this.#writeConfigurationEndpoint, data);
	}

	/**
	 * Retrieves information regarding the remote service (e.g. version number, current user identifier, etc).
	 *
	 * @public
	 * @async
	 * @returns {Promise<Schema.UserConfigurationServiceMetadata>}
	 */
	async readServiceMetadata() {
		this.#checkStart();

		return Gateway.invoke(this.#metadataReadEndpoint);
	}

	/**
	 * Creates and starts a new {@link UserConfigurationGateway} for use in the public test environment.
	 *
	 * @public
	 * @static
	 * @async
	 * @param {JwtProvider} jwtProvider
	 * @returns {Promise<UserConfigurationGateway>}
	 */
	static async forTest(jwtProvider) {
		assert.argumentIsRequired(jwtProvider, 'jwtProvider', JwtProvider, 'JwtProvider');

		return UserConfigurationGateway.#start(new UserConfigurationGateway(REST_API_SECURE_PROTOCOL, Configuration.testHost, REST_API_SECURE_PORT, 'test'), jwtProvider);
	}

	/**
	 * Creates and starts a new {@link UserConfigurationGateway} for use in the private development environment.
	 *
	 * @public
	 * @static
	 * @async
	 * @param {JwtProvider} jwtProvider
	 * @returns {Promise<UserConfigurationGateway>}
	 */
	static async forDevelopment(jwtProvider) {
		assert.argumentIsRequired(jwtProvider, 'jwtProvider', JwtProvider, 'JwtProvider');

		return UserConfigurationGateway.#start(new UserConfigurationGateway(REST_API_SECURE_PROTOCOL, Configuration.developmentHost, REST_API_SECURE_PORT, 'development'), jwtProvider);
	}

	/**
	 * Creates and starts a new {@link UserConfigurationGateway} for use in the private staging environment.
	 *
	 * @public
	 * @static
	 * @async
	 * @param {JwtProvider} jwtProvider
	 * @returns {Promise<UserConfigurationGateway>}
	 */
	static async forStaging(jwtProvider) {
		assert.argumentIsRequired(jwtProvider, 'jwtProvider', JwtProvider, 'JwtProvider');

		return UserConfigurationGateway.#start(new UserConfigurationGateway(REST_API_SECURE_PROTOCOL, Configuration.stagingHost, REST_API_SECURE_PORT, 'staging'), jwtProvider);
	}

	/**
	 * Creates and starts a new {@link UserConfigurationGateway} for use in the private demo environment.
	 *
	 * @public
	 * @static
	 * @async
	 * @param {JwtProvider} jwtProvider
	 * @returns {Promise<UserConfigurationGateway>}
	 */
	static async forDemo(jwtProvider) {
		assert.argumentIsRequired(jwtProvider, 'jwtProvider', JwtProvider, 'JwtProvider');

		return UserConfigurationGateway.#start(new UserConfigurationGateway(REST_API_SECURE_PROTOCOL, Configuration.demoHost, REST_API_SECURE_PORT, 'demo'), jwtProvider);
	}

	/**
	 * Creates and starts a new {@link UserConfigurationGateway} for use in the private admin environment.
	 *
	 * @public
	 * @static
	 * @async
	 * @param {JwtProvider} jwtProvider
	 * @returns {Promise<UserConfigurationGateway>}
	 */
	static async forAdmin(jwtProvider) {
		assert.argumentIsRequired(jwtProvider, 'jwtProvider', JwtProvider, 'JwtProvider');

		return UserConfigurationGateway.#start(new UserConfigurationGateway(REST_API_SECURE_PROTOCOL, Configuration.adminHost, REST_API_SECURE_PORT, 'admin'), jwtProvider);
	}

	/**
	 * Creates and starts a new {@link UserConfigurationGateway} for use in the public production environment.
	 *
	 * @public
	 * @static
	 * @async
	 * @param {JwtProvider} jwtProvider
	 * @returns {Promise<UserConfigurationGateway>}
	 */
	static async forProduction(jwtProvider) {
		assert.argumentIsRequired(jwtProvider, 'jwtProvider', JwtProvider, 'JwtProvider');

		return UserConfigurationGateway.#start(new UserConfigurationGateway(REST_API_SECURE_PROTOCOL, Configuration.productionHost, REST_API_SECURE_PORT, 'production'), jwtProvider);
	}

	/**
	 * @protected
	 * @override
	 */
	_onDispose() {
		return;
	}

	toString() {
		return `[UserConfigurationGateway]`;
	}

	static async #start(gateway, jwtProvider) {
		await gateway.connect(jwtProvider);

		return gateway;
	}

	#checkStart() {
		if (this.disposed) {
			throw new Error('Unable to use gateway, the gateway has been disposed.');
		}

		if (!this.#started) {
			throw new Error('Unable to use gateway, the gateway has not started.');
		}
	}
}
