import { DemoExperienceStatusEnum } from '~/components/RosaHandsOn/DemoExperienceModels';

import {
  DEMO_EXPERIENCE_POLLING_INTERVAL_MS,
  getDemoExperienceRefetchInterval,
  isTerminalDemoExperienceStatus,
} from './demoExperiencePolling';

describe('demoExperiencePolling', () => {
  describe('isTerminalDemoExperienceStatus', () => {
    it.each([
      DemoExperienceStatusEnum.Available,
      DemoExperienceStatusEnum.Failed,
      DemoExperienceStatusEnum.Unavailable,
      'quota-exceeded' as const,
    ])('returns true for %s', (status) => {
      expect(isTerminalDemoExperienceStatus(status)).toBe(true);
    });

    it.each([
      DemoExperienceStatusEnum.Requested,
      DemoExperienceStatusEnum.Deploying,
      DemoExperienceStatusEnum.Started,
      undefined,
    ])('returns false for %s', (status) => {
      expect(isTerminalDemoExperienceStatus(status)).toBe(false);
    });
  });

  describe('getDemoExperienceRefetchInterval', () => {
    it('returns false when there is no cached experience', () => {
      expect(getDemoExperienceRefetchInterval(undefined)).toBe(false);
    });

    it('returns false when the cached experience is terminal', () => {
      expect(
        getDemoExperienceRefetchInterval({
          status: DemoExperienceStatusEnum.Available,
          quota: { current: 0, limit: 3 },
        }),
      ).toBe(false);
      expect(
        getDemoExperienceRefetchInterval({
          status: 'quota-exceeded',
          quota: { current: 3, limit: 3 },
        }),
      ).toBe(false);
    });

    it('returns the polling interval while the experience is in progress', () => {
      expect(
        getDemoExperienceRefetchInterval({
          status: DemoExperienceStatusEnum.Requested,
          quota: { current: 0, limit: 3 },
        }),
      ).toBe(DEMO_EXPERIENCE_POLLING_INTERVAL_MS);
      expect(
        getDemoExperienceRefetchInterval({
          status: DemoExperienceStatusEnum.Deploying,
          quota: { current: 1, limit: 3 },
        }),
      ).toBe(DEMO_EXPERIENCE_POLLING_INTERVAL_MS);
      expect(
        getDemoExperienceRefetchInterval({
          status: DemoExperienceStatusEnum.Started,
          quota: { current: 1, limit: 3 },
        }),
      ).toBe(DEMO_EXPERIENCE_POLLING_INTERVAL_MS);
    });
  });
});
