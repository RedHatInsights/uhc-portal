import {
  AugmentedDemoExperience,
  AugmentedDemoExperienceStatus,
} from '~/components/RosaHandsOn/augmentedModelTypes';
import { DemoExperienceStatusEnum } from '~/components/RosaHandsOn/DemoExperienceModels';

import { queryConstants } from '../queriesConstants';

export const DEMO_EXPERIENCE_QUERY_KEY = [queryConstants.FETCH_ROSA_HANDS_ON_DEMO] as const;

export const DEMO_EXPERIENCE_POLLING_INTERVAL_MS = 5000;

export const isTerminalDemoExperienceStatus = (status?: AugmentedDemoExperienceStatus): boolean =>
  status === DemoExperienceStatusEnum.Available ||
  status === DemoExperienceStatusEnum.Failed ||
  status === DemoExperienceStatusEnum.Unavailable ||
  status === 'quota-exceeded';

/** No data / failed init → do not poll. Non-terminal cached status → poll every 5s. */
export const getDemoExperienceRefetchInterval = (
  demoExperience?: AugmentedDemoExperience,
): number | false => {
  if (!demoExperience || isTerminalDemoExperienceStatus(demoExperience.status)) {
    return false;
  }
  return DEMO_EXPERIENCE_POLLING_INTERVAL_MS;
};
