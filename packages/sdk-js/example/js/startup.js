import { UserConfigurationGateway, version } from '../../lib/index.js';
import JwtProvider from '../../lib/security/JwtProvider.js';

class PageModel {
	#gateway;
	#connecting;
	#preferences;

	constructor() {
		this.#gateway = null;

		this.connected = ko.observable(false);
		this.#connecting = ko.observable(false);

		this.context = ko.observable('barchart');

		this.user = ko.observable('113692067');
		this.userDescription = ko.observable(null);

		this.environment = ko.observable('test');
		this.environmentDescription = ko.observable(null);

		this.#preferences = ko.observable(null);

		this.console = ko.observableArray([ ]);
		this.version = ko.observable({ });

		this.activeTemplate = ko.observable('disconnected-template');

		this.loaded = ko.computed(() => {
			return this.#preferences() !== null;
		});

		this.canConnect = ko.computed(() => {
			return !this.#connecting() && !this.connected() && (this.environment().toLowerCase() === 'dev' || this.environment().toLowerCase() === 'test');
		});
		this.canDisconnect = ko.computed(() => {
			return this.connected();
		});
	}

	#writeConsoleText(text) {
		this.console.push(text);
	}

	#writeConsoleObject(data) {
		this.console.push(JSON.stringify(data, null, 2));
	}

	async connect() {
		if (!this.canConnect()) {
			return;
		}

		this.disconnect();

		this.#connecting(true);

		let started = false;

		try {
			const environment = this.environment().toLowerCase();

			if (environment === 'dev') {
				this.#gateway = await UserConfigurationGateway.forDevelopment(JwtProvider.forDevelopment(this.user(), this.context()));
			} else if (environment === 'test') {
				this.#gateway = await UserConfigurationGateway.forTest(JwtProvider.forTest(this.user(), this.context()));
			} else {
				throw new Error('Unsupported environment.');
			}

			const data = await this.#gateway.readServiceMetadata();

			this.version({ sdk: version, api: data.server.semver });

			this.userDescription(data.user.id + '@' + data.context.id);
			this.environmentDescription(this.#gateway.environment);

			this.activeTemplate('console-template');

			started = true;
		} catch (error) {
			console.log(error);

			this.#writeConsoleObject(error);
		}

		this.#connecting(false);

		if (started) {
			this.connected(true);

			return this.#readConfiguration(false);
		}

		this.disconnect();
	}

	disconnect() {
		if (this.#gateway === null) {
			return;
		}

		if (this.#gateway) {
			this.#gateway.dispose();
			this.#gateway = null;
		}

		this.console.removeAll();

		this.#preferences(null);

		this.environmentDescription(null);
		this.userDescription(null);

		//this.version({ });

		this.#connecting(false);
		this.connected(false);

		this.activeTemplate('disconnected-template');
	}

	async #readConfiguration(clear) {
		if (clear) {
			this.console.removeAll();
		}

		const action = 'userConfigurationGateway.readConfiguration()';

		try {
			const data = await this.#gateway.readConfiguration();

			this.#writeConsoleText(action);
			this.#writeConsoleObject(data);

			this.#preferences(data);
		} catch (error) {
			this.#writeConsoleText(action);
			this.#writeConsoleText(error);

			this.#preferences(null);
		}
	}

	handleLoginKeypress(d, e) {
		const enterKey = e.keyCode === 13;

		if (enterKey) {
			this.connect();
		}

		return !enterKey;
	}
}

$(document).ready(function() {
	const pageModel = new PageModel();

	ko.applyBindings(pageModel, $('body')[0]);
});
