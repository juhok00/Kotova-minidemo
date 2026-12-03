// Fixed vocabularies. They must stay identical to the database lists in allowed_skills(),
// allowed_qualifications(), allowed_tasks(), allowed_services() and allowed_recurrences()
// (migrations 20261202000001, 20261203000001 and 20261203000002): a change to one needs the
// same change in the other.
export const SKILLS = ['perus', 'lattiat', 'keittio', 'desinfiointi'] as const;
export const QUALIFICATIONS = [
  'hygieniapassi',
  'turvallisuusselvitys',
  'tyoturvallisuuskortti',
  'rokotussuoja_48',
] as const;
export const TASKS = [
  'perussiivous',
  'ikkunanpesu',
  'lattianhoito',
  'keittiosiivous',
  'tehodesinfiointi',
  'kylpyhuone_sauna',
  'uuni_jaakaappi',
  'kaappien_sisapinnat',
] as const;
export const SERVICES = [
  'kotisiivous',
  'kertasiivous',
  'muuttosiivous',
  'ikkunanpesu',
  'toimitilasiivous',
] as const;
export const RECURRENCES = ['weekly', 'biweekly', 'every_4_weeks'] as const;
/** A home (koti) or a business site (toimitila). */
export const SITE_KINDS = ['koti', 'toimitila'] as const;

export type Skill = (typeof SKILLS)[number];
export type Qualification = (typeof QUALIFICATIONS)[number];
export type Task = (typeof TASKS)[number];
export type Service = (typeof SERVICES)[number];
export type Recurrence = (typeof RECURRENCES)[number];
export type SiteKind = (typeof SITE_KINDS)[number];

/** Half-open range [start, end), the same as the database tstzrange default. */
export type TimeRange = { start: Date; end: Date };

export type UrgencyTier = 'advance' | 'short_notice' | 'in_progress';

/** The booking as it would be after the change, plus what ranking needs to know about it. */
export type MatchRequest = {
  bookingId: string;
  site: { id: string; area: string; requiredQualifications: readonly Qualification[] };
  range: TimeRange;
  tasks: readonly Task[];
  /** The cleaner on the booking's active shift now, if any. */
  currentWorkerId: string | null;
  /**
   * The site's regular cleaner (vakiosiivooja), always ranked first in their group. Absent or
   * null means none.
   */
  regularCleaner?: { workerId: string; recurrence: Recurrence } | null;
  urgency: UrgencyTier;
  now: Date;
};

export type WeeklyAvailability = {
  /** 1 = Monday, 7 = Sunday (Helsinki). */
  isoWeekday: number;
  /** Helsinki local time, 'HH:mm' or 'HH:mm:ss'. */
  startLocal: string;
  endLocal: string;
};

export type WorkerShift = {
  bookingId: string;
  siteId: string;
  area: string;
  range: TimeRange;
  /** For display only (dashboard, cleaners page); matching never reads it. */
  siteName?: string;
};

export type WorkerData = {
  id: string;
  name: string;
  skills: readonly Skill[];
  qualifications: readonly Qualification[];
  contractMinutesPerWeek: number;
  availability: readonly WeeklyAvailability[];
  reserveSlots: readonly TimeRange[];
  absences: readonly { range: TimeRange; reason: string }[];
  /** Active shifts only, past and future. The caller leaves out cancelled shifts. */
  shifts: readonly WorkerShift[];
};

export type ViolationCode =
  | 'unavailable'
  | 'absent'
  | 'overlap'
  | 'travel_buffer'
  | 'missing_skill'
  | 'missing_qualification'
  | 'over_weekly_cap'
  | 'over_contract';

export type Violation = { code: ViolationCode; overridable: boolean; text: string };

export type ScorePartKey = 'fairness' | 'familiarity' | 'continuity' | 'reserve';

/** One part of a candidate's score, with a Finnish explanation of why it got those points. */
export type ScorePart = { key: ScorePartKey; points: number; max: number; text: string };

export type RankedCandidate = {
  workerId: string;
  name: string;
  score: number;
  /** The score's parts; their points add up to `score`. */
  scoreParts: ScorePart[];
  /** Finnish explanation lines for the supervisor. */
  explanation: string[];
  /** Minutes in the ISO week of the new start, including the new range. */
  weekMinutes: number;
  inReserve: boolean;
  /** The site's required qualifications this cleaner holds (shown as met, in green). */
  metQualifications: Qualification[];
};

export type NearMatch = RankedCandidate & {
  violations: Violation[];
  /** True when every violation can be overridden by the supervisor with a reason. */
  canOverride: boolean;
};

export type RankingResult = { eligible: RankedCandidate[]; nearMatches: NearMatch[] };

export type AlternativeSlot = { start: Date; end: Date; bestWorkerId: string };
