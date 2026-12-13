import { Timestamp } from 'firebase/firestore';

export type OfferCategory = 'strength' | 'nutrition_group' | 'duo' | 'running_club';

export type SessionFormat =
  | '1-on-1'
  | 'Duo (2 Mates)'
  | 'Small Group (Up to 8)'
  | 'Run Club (Up to 16)';

export type MemberGoal =
  | 'Strength Training'
  | 'Weight Loss & Nutrition'
  | 'Duo Sessions'
  | 'Running Club';

export type SlotStatus = 'open' | 'full' | 'cancelled';

export type BookingType = 'individual' | 'duo' | 'group';

export type MessageChannel =
  | 'general'
  | 'running_club'
  | 'duo_finder'
  | 'nutrition'
  | 'direct';

export type SocialPlatform = 'none' | 'Instagram' | 'Strava' | 'TikTok' | 'X';

export type ForumCategory =
  | 'Informal Meetup'
  | 'Training Discussion'
  | 'Meal & Macro Prep'
  | 'Race & Pacing Crew';

export type BadgeCode =
  | 'first_session'
  | 'five_club'
  | 'ten_club'
  | 'duo_partner'
  | 'run_club_pacer'
  | 'macro_streak'
  | 'consistency_streak'
  | 'heavy_lifter_pb'
  | 'meetup_host'
  | (string & {});

export type BadgeCategory =
  | 'session_milestone'
  | 'challenge_completed'
  | 'personal_best'
  | 'duo_accountability';

export type SocialHighlightType =
  | 'Workout Highlight'
  | 'Recent Workout'
  | 'Nutrition & Meal Prep'
  | 'Personal Best'
  | 'Trainer Broadcast';

export type ParkrunPaceGroup =
  | 'Sub-22m Tempo Crew'
  | '25m-28m Social Pace'
  | '30m+ Run/Walk & Talk'
  | 'First-Timer Welcome Squad';

export type CommonExerciseName =
  | 'Barbell Back Squat'
  | 'Trap-Bar Deadlift'
  | 'Barbell Bench Press'
  | 'Overhead Barbell Press'
  | 'Romanian Deadlift (RDL)'
  | 'Kettlebell Front Rack Squat'
  | 'Weighted Pull-Ups'
  | 'Dumbbell Bulgarian Split Squat'
  | 'Barbell Hip Thrust'
  | '5K Tempo Treadmill / Track Run';

export type TeamSquadName =
  | 'Iron Barbell Squad'
  | 'Riverside Tempo Crew'
  | 'Fat-Loss & Macro Titans'
  | 'Duo Accountability Chargers';

export type MealSlotType =
  | 'Breakfast'
  | 'Mid-Morning Fuel'
  | 'Lunch'
  | 'Pre/Post-Workout'
  | 'Dinner'
  | 'Snack'
  | 'Full Day Schedule Upload';

export type ClientProgressionLevel = 1 | 2 | 3 | 4;

export type UserAccessTier = 'free' | 'paid' | 'paying_user' | 'admin' | 'developer';

export type SiteModuleKey =
  | 'home_and_raunds'
  | 'booking_diary'
  | 'free_parkrun'
  | 'meal_photo_ai'
  | 'fitness_hub_macros'
  | 'booking_diary_2'
  | 'community_hub'
  | 'booking_system_3'
  | 'social_and_badges';

export interface MemberProfile {
  id: string;
  uid: string;
  displayName: string;
  email?: string;
  accessTier?: UserAccessTier;
  goal: MemberGoal;
  bio: string;
  sessionsCompleted: number;
  level?: ClientProgressionLevel;
  unlockedModules?: SiteModuleKey[];
  coachPersonalNote?: string;
  challengesCompleted?: number;
  personalBestsCount?: number;
  latestPbSummary?: string;
  socialConsentGranted?: boolean;
  socialPlatform?: SocialPlatform;
  socialHandle?: string;
  teamName?: TeamSquadName;
  specificGoalTarget?: string;
  targetDailyCalories?: number;
  targetProteinGrams?: number;
  targetCarbsGrams?: number;
  targetFatGrams?: number;
  currentWeightKg?: number;
  targetWeightKg?: number;
  shareBookingsWithCommunity?: boolean;
  allowDirectMessages?: boolean;
  shareMealsWithCommunity?: boolean;
  shareProgressWithCommunity?: boolean;
  visibility: 'community';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TrainingOffer {
  id: string;
  title: string;
  category: OfferCategory;
  description: string;
  pricePence: number;
  durationMinutes: number;
  maxParticipants: number;
  sessionFormat: SessionFormat;
  active: boolean;
  authorId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DiarySlot {
  id: string;
  offerId: string;
  offerTitle: string;
  category: OfferCategory;
  dateIso: string;
  startTime: string;
  durationMinutes: number;
  pricePence: number;
  maxCapacity: number;
  bookedCount: number;
  location: string;
  status: SlotStatus;
  authorId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Booking {
  id: string;
  slotId: string;
  offerTitle: string;
  dateIso: string;
  startTime: string;
  userId: string;
  userName: string;
  bookingType: BookingType;
  spotsBooked: number;
  partnerId: string;
  partnerName: string;
  amountPaidPence: number;
  paymentRef: string;
  status: 'confirmed' | 'cancelled';
  sharedWithCommunity?: boolean;
  visibility: 'community';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CommunityMessage {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  channel: MessageChannel;
  text: string;
  linkedSlotId: string;
  linkedSlotLabel: string;
  createdAt?: Timestamp | null;
}

export interface ForumPost {
  id: string;
  authorId: string;
  authorName: string;
  category: ForumCategory;
  title: string;
  body: string;
  meetupLocation: string;
  meetupDateIso: string;
  rsvpCount: number;
  replyCount: number;
  visibility: 'community';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ForumReply {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  body: string;
  visibility: 'community';
  createdAt?: Timestamp | null;
}

export interface AchievementBadge {
  id: string;
  userId: string;
  userName: string;
  badgeCode: BadgeCode;
  badgeTitle: string;
  category: BadgeCategory;
  detail: string;
  visibility: 'community';
  createdAt?: Timestamp | null;
}

export interface SocialMediaHighlight {
  id: string;
  authorId: string;
  authorName: string;
  sourcePlatform:
    | 'Instagram'
    | 'Strava'
    | 'TikTok'
    | 'X'
    | 'In-App Workout Log'
    | 'All Official Channels';
  socialHandle: string;
  highlightType: SocialHighlightType;
  caption: string;
  workoutOrMealTag: string;
  syndicatedNetworks: string;
  userConsentVerified: boolean;
  likesCount: number;
  visibility: 'community';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FreeEventRsvp {
  id: string;
  eventId: string;
  eventTitle: string;
  saturdayDateIso: string;
  userId: string;
  userName: string;
  paceGroup: ParkrunPaceGroup;
  bringingMateName: string;
  visibility: 'community';
  createdAt?: Timestamp | null;
}

export interface WorkoutLog {
  id: string;
  userId: string;
  userName: string;
  dateIso: string;
  exerciseName: CommonExerciseName;
  sets: number;
  reps: number;
  weightKg: number;
  totalVolumeKg: number;
  notes: string;
  sharedToSocialFeed: boolean;
  visibility: 'community';
  createdAt?: Timestamp | null;
}

export interface WorkoutTemplateExerciseItem {
  id: string;
  exerciseName: CommonExerciseName;
  sets: number;
  reps: number;
  weightKg: number;
  notes: string;
  trainerVideoUrl?: string;
  trainerFormCue?: string;
}

export type MuscleFocusCategory =
  | 'Glutes'
  | 'Hamstrings'
  | 'Quads'
  | 'Calves'
  | 'Abdominals'
  | 'Side Abdominals'
  | 'Chest'
  | 'Triceps'
  | 'Biceps'
  | 'Shoulders'
  | 'Rear Delts'
  | 'Traps'
  | 'Back';

export type WorkoutTemplateFocusCategory =
  | MuscleFocusCategory
  | MemberGoal
  | 'Custom Routine';

export interface WorkoutTemplate {
  id: string;
  userId?: string;
  name: string;
  focusCategory: WorkoutTemplateFocusCategory;
  description: string;
  exercises: WorkoutTemplateExerciseItem[];
  isCustom?: boolean;
  isRecurring?: boolean;
  recurringScheduleLabel?: string;
  usageCount?: number;
  lastUsedDateIso?: string;
  createdAtIso: string;
}

export interface MealScheduleEntry {
  id: string;
  userId: string;
  userName: string;
  teamName: TeamSquadName;
  dateIso: string;
  mealSlot: MealSlotType;
  scheduleTitle: string;
  itemsSummary: string;
  caloriesKcal: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fibreGrams: number;
  waterLitres: number;
  sharedWithTeam: boolean;
  visibility: 'community';
  sharedWithMemberIds?: string[];
  sharedWithMemberNames?: string[];
  sugarGrams?: number;
  saltGrams?: number;
  photoDataUrl?: string;
  createdAt?: Timestamp | null;
}

export interface FitnessProgressEntry {
  id: string;
  userId: string;
  userName: string;
  teamName: TeamSquadName;
  dateIso: string;
  bodyweightKg: number;
  benchmarkLiftKg: number;
  fiveKmTimeSeconds: number;
  weeklySessionsCount: number;
  readinessScore: number;
  note: string;
  sharedWithTeam: boolean;
  visibility: 'community';
  proteinGrams?: number;
  carbsGrams?: number;
  fatGrams?: number;
  totalMacrosGrams?: number;
  caloriesKcal?: number;
  createdAt?: Timestamp | null;
}

export interface ActivityWeatherSnapshot {
  capturedAtIso: string;
  temperatureC: number;
  feelsLikeC: number;
  conditionText: string;
  conditionType: string;
  iconCode?: string;
  iconBaseUri?: string;
  windSpeedKmh: number;
  windCardinal: string;
  windDegrees?: number;
  windGustKmh?: number;
  humidityPct: number;
  precipProbabilityPct: number;
  precipMm?: number;
  uvIndex?: number;
  cloudCoverPct?: number;
  isDaytime?: boolean;
  provider:
    | 'openweathermap'
    | 'google_weather'
    | 'open_meteo'
    | 'regional_estimate_fallback';
}

export interface RunCoordinatePoint {
  lat: number;
  lng: number;
  timestampMs: number;
  accuracyMeters?: number;
  altitudeMeters?: number;
  speedMps?: number;
}

export interface RunKmSplit {
  kmIndex: number;
  splitSeconds: number;
  paceSecPerKm: number;
  elevationDeltaM?: number;
}

export type RunLogSource = 'gps_live' | 'gps_simulated' | 'manual_route';

export type RunLogSessionStatus = 'tracking' | 'paused' | 'completed';

export type SessionFootageSource =
  | 'camera_live'
  | 'camera_hud_composite'
  | 'telemetry_canvas'
  | 'uploaded_video';

export interface SessionFootageClip {
  id: string;
  recordedAtIso: string;
  durationSeconds: number;
  mimeType: string;
  sizeBytes: number;
  source: SessionFootageSource;
  label: string;
  lat?: number;
  lng?: number;
  altitudeMeters?: number;
  sessionElapsedSeconds?: number;
  distanceMeters?: number;
  kmIndex?: number;
  speedKmhAtCapture?: number;
}

export interface RunLogEntry {
  id: string;
  userId: string;
  userName: string;
  dateIso: string;
  startedAtIso: string;
  endedAtIso: string;
  startTimestampMs?: number;
  endTimestampMs?: number;
  status?: RunLogSessionStatus;
  routeName: string;
  routeSignature: string;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  distanceMeters: number;
  durationSeconds: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  avgPaceSecPerKm: number;
  caloriesBurned: number;
  bodyweightKgUsed: number;
  elevationGainM: number;
  points: RunCoordinatePoint[];
  splits: RunKmSplit[];
  source: RunLogSource;
  weather?: ActivityWeatherSnapshot;
  footageClips?: SessionFootageClip[];
  notes: string;
  createdAt?: Timestamp | null;
}

export type BikeCategory =
  | 'road_aero'
  | 'road_endurance'
  | 'gravel'
  | 'mtb'
  | 'hybrid_commuter'
  | 'folding_city'
  | 'ebike'
  | 'tt_triathlon';

export interface BikeAssumptions {
  bikeCategory: BikeCategory;
  categoryLabel: string;
  estimatedBikeWeightKg: number;
  tireWidthMm: number;
  rollingResistanceCrr: number;
  dragAreaCdaM2: number;
  drivetrainEfficiency: number;
  expectedCruiseSpeedKmhMin: number;
  expectedCruiseSpeedKmhMax: number;
  calorieMultiplierFactor: number;
  ebikeAssistReductionPct: number;
  assumptionRationale: string;
  inferredBy: 'gemini_ai' | 'bike_catalog_fallback' | 'user_custom';
}

export interface CycleLogEntry {
  id: string;
  activityType: 'cycling';
  userId: string;
  userName: string;
  dateIso: string;
  startedAtIso: string;
  endedAtIso: string;
  startTimestampMs?: number;
  endTimestampMs?: number;
  status?: RunLogSessionStatus;
  routeName: string;
  routeSignature: string;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  distanceMeters: number;
  durationSeconds: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  avgPaceSecPerKm: number;
  caloriesBurned: number;
  estimatedPowerWatts: number;
  bodyweightKgUsed: number;
  elevationGainM: number;
  points: RunCoordinatePoint[];
  splits: RunKmSplit[];
  source: RunLogSource;
  bikeMake: string;
  bikeModel: string;
  bikeMakeAndModel?: string;
  bikeAssumptions: BikeAssumptions;
  weather?: ActivityWeatherSnapshot;
  footageClips?: SessionFootageClip[];
  notes: string;
  createdAt?: Timestamp | null;
}

/**
 * Synchronized validation constraints from firebase-blueprint.json
 */
export const BLUEPRINT_CONSTRAINTS = {
  ID_MAX_LENGTH: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_ISO_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  TIME_24H_PATTERN: /^\d{2}:\d{2}$/,
  DISPLAY_NAME_MAX: 80,
  BIO_MAX: 280,
  PB_SUMMARY_MAX: 140,
  SOCIAL_HANDLE_MAX: 60,
  GOAL_TARGET_MAX: 160,
  OFFER_TITLE_MIN: 2,
  OFFER_TITLE_MAX: 100,
  OFFER_DESC_MIN: 5,
  OFFER_DESC_MAX: 600,
  LOCATION_MIN: 2,
  LOCATION_MAX: 120,
  MESSAGE_TEXT_MAX: 500,
  LINKED_SLOT_LABEL_MAX: 120,
  FORUM_TITLE_MAX: 120,
  FORUM_BODY_MAX: 1000,
  FORUM_REPLY_MAX: 600,
  BADGE_TITLE_MAX: 80,
  BADGE_DETAIL_MAX: 160,
  SOCIAL_CAPTION_MAX: 500,
  SOCIAL_TAG_MAX: 120,
  WORKOUT_NOTES_MAX: 240,
  MEAL_TITLE_MAX: 140,
  MEAL_ITEMS_MAX: 500,
  PROGRESS_NOTE_MAX: 240,
  RUN_ROUTE_NAME_MAX: 100,
  RUN_NOTES_MAX: 240,
  RUN_POINTS_MAX: 120,
  RUN_SPLITS_MAX: 50,
  BIKE_MAKE_MAX: 60,
  BIKE_MODEL_MAX: 80,
  BIKE_RATIONALE_MAX: 320,
  WEATHER_DESC_MAX: 80,
  FOOTAGE_CLIPS_MAX: 8,
  FOOTAGE_LABEL_MAX: 100,
} as const;

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, BLUEPRINT_CONSTRAINTS.ID_MAX_LENGTH);
  return cleaned.length > 0 ? cleaned : 'id_fallback';
}


