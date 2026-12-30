import { configurationContract } from './configuration.js';
import { mountIndicator } from './indicator-runtime.js';
import { paint } from './artwork.js';

export function mountQuarterTurnSpinner(host, options = {}) {
  return mountIndicator(host, options, configurationContract, paint, [200, 200]);
}
