// Public interface of the matching domain. Other features import from here only.
export { findAlternativeSlots } from './alternatives';
export { OVERRIDABLE_CODES, TRAVEL_BUFFER_MINUTES } from './constraints';
export { formatHours } from './explain';
export { HARD_WEEKLY_CAP_MINUTES } from './hours';
export {
  QUALIFICATION_HINTS,
  QUALIFICATION_LABELS,
  QUALIFICATION_SHORT_LABELS,
} from './qualifications';
export { rankCandidates } from './rank';
export {
  resolveRequestedRange,
  resolveRequestedTasks,
  type BookingForRequest,
  type ChangeRequestFields,
} from './request';
export {
  SCORE_PART_LABELS,
  SCORE_WEIGHTS,
  scoreEvaluation,
  scoreParts,
  type ScoreWeights,
} from './scoring';
export { SKILL_LABELS, TASK_LABELS, TASK_SKILLS, requiredSkillsForTasks } from './tasks';
export { QUALIFICATIONS, SKILLS, TASKS } from './types';
export type {
  AlternativeSlot,
  MatchRequest,
  NearMatch,
  Qualification,
  RankedCandidate,
  RankingResult,
  ScorePart,
  ScorePartKey,
  Skill,
  Task,
  TimeRange,
  UrgencyTier,
  Violation,
  ViolationCode,
  WeeklyAvailability,
  WorkerData,
  WorkerShift,
} from './types';
export { URGENCY_LABELS, compareQueueItems, computeUrgency, type QueueItem } from './urgency';
