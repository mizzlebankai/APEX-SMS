import { indicatorContract } from './indicator-contract.js';

export const configurationContract = indicatorContract({
  id: 'quarter-turn-spinner',
  title: 'Quarter Turn Spinner',
  width: 335,
  ink: ['Leading arcs', '#d0e8ff'],
  accent: ['Following arcs', '#4b84cd'],
  period: 2.5,
  controls: [
    ['offset', 'Radial offset', 16, 7, 24],
    ['weight', 'Arc weight', 7, 3, 12],
  ],
});
export const { defaults, normalize } = configurationContract;
