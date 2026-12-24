import metadata from '../package.json' with { type: 'json' };

import UserConfigurationGateway from './gateway/UserConfigurationGateway.js';

const version = metadata.version;

export { UserConfigurationGateway, version };
