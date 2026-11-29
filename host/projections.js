/** The session projections powering the cost views and the usage overview. */
import { identitySchema } from './schema.js';
import {
  initTimeline, applyTimeline, viewTimeline,
  initActivity, applyActivity, viewActivity,
} from './fold.js';

export const tcTimelineProjection = {
  // 7: tool-call counters, the command ledger, the file-op ledger, per-file line
  // deltas and the user/assistant/skill counters joined the timeline view.
  key: 'tcTimeline', stateVersion: 7, stateSchema: identitySchema,
  init: () => initTimeline(),
  apply: (state, event) => applyTimeline(state, event),
  wire: { viewSchema: identitySchema, view: viewTimeline, summary: false },
};

export const tcActivityProjection = {
  // 6: the hourly cells hold request counts (`hourRequests`) instead of token
  // sums, so the dashboard's heat strip reads density while the trend card
  // beside it reads tokens. The version is bumped because a cached day row
  // written by the old fold carries the token map and no counters at all, and
  // the dashboard cannot tell an old row from a quiet hour.
  // 5 added the two newest days' hour-of-day cells; 4 the bounded tool /
  // program / skill tallies; 3 the peak / off-peak token split.
  key: 'tcActivity', stateVersion: 6, stateSchema: identitySchema,
  init: () => initActivity(),
  apply: (state, event) => applyActivity(state, event),
  wire: { viewSchema: identitySchema, view: viewActivity },
};

export const contextProjections = [tcTimelineProjection, tcActivityProjection];
