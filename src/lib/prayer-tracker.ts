export const PRAYERS = [
  { id: "fajr", label: "Fajr" },
  { id: "zuhr", label: "Zuhr" },
  { id: "asr", label: "Asr" },
  { id: "maghrib", label: "Maghrib" },
  { id: "isha", label: "Isha" },
] as const;

export const PRAYER_STATUSES = [
  { id: "with_jamat", label: "With Jamat" },
  { id: "without_jamat", label: "Without Jamat" },
  { id: "home_on_time", label: "At home on time" },
  { id: "home_qaza", label: "At home qaza" },
  { id: "missed", label: "Missed that day" },
] as const;

export const DAILY_ITEMS = [
  { id: "morning", label: "Morning" },
  { id: "evening", label: "Evening" },
  { id: "supplications_morning", label: "Supplications Morning" },
  { id: "supplications_evening", label: "Supplications Evening" },
  { id: "supplications_travel", label: "Supplications Travel" },
  { id: "supplications_other", label: "Supplications Other" },
] as const;

export type PrayerId = (typeof PRAYERS)[number]["id"];
export type PrayerStatus = (typeof PRAYER_STATUSES)[number]["id"];
export type DailyItemId = (typeof DAILY_ITEMS)[number]["id"];
export type SummaryPeriod = "week" | "month";

export interface DayRecord {
  prayers: Partial<Record<PrayerId, PrayerStatus>>;
  items: Record<DailyItemId, boolean>;
  notes: string;
}

export interface TrackerState {
  days: Record<string, DayRecord>;
  makeup: Record<PrayerId, number>;
  undo: PrayerId[];
  sampleMode: boolean;
}

export interface PrayerSummaryRow {
  prayer: PrayerId | "total";
  counts: Record<PrayerStatus, number>;
  makeup: number;
  pending: number;
  percent: number;
}

export interface DailyItemSummary {
  item: DailyItemId;
  count: number;
  percent: number | null;
}

export interface PeriodSummary {
  dates: string[];
  dayCount: number;
  denominator: number;
  prayerPercent: number;
  onTimePercent: number;
  jamatPercent: number;
  totalOffered: number;
  rows: PrayerSummaryRow[];
  items: DailyItemSummary[];
}

const DONE_STATUSES: PrayerStatus[] = ["with_jamat", "without_jamat", "home_on_time", "home_qaza"];
const ON_TIME_STATUSES: PrayerStatus[] = ["with_jamat", "without_jamat", "home_on_time"];

export function createEmptyTracker(): TrackerState {
  return {
    days: {},
    makeup: { fajr: 0, zuhr: 0, asr: 0, maghrib: 0, isha: 0 },
    undo: [],
    sampleMode: false,
  };
}

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function todayDateKey(): string {
  return localDateKey(new Date());
}

export function dateFromKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year ?? 2000, (month ?? 1) - 1, day ?? 1, 12);
}

export function addDays(dateKey: string, amount: number): string {
  const date = dateFromKey(dateKey);
  date.setDate(date.getDate() + amount);
  return localDateKey(date);
}

export function shiftPeriod(dateKey: string, period: SummaryPeriod, amount: number): string {
  if (period === "week") return addDays(dateKey, amount * 7);
  const date = dateFromKey(dateKey);
  return localDateKey(new Date(date.getFullYear(), date.getMonth() + amount, 1, 12));
}

export function isPrayerId(value: unknown): value is PrayerId {
  return typeof value === "string" && PRAYERS.some((prayer) => prayer.id === value);
}

export function isPrayerStatus(value: unknown): value is PrayerStatus {
  return typeof value === "string" && PRAYER_STATUSES.some((status) => status.id === value);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = dateFromKey(value);
  return localDateKey(date) === value;
}

function blankItems(): Record<DailyItemId, boolean> {
  return {
    morning: false,
    evening: false,
    supplications_morning: false,
    supplications_evening: false,
    supplications_travel: false,
    supplications_other: false,
  };
}

export function createEmptyDayRecord(): DayRecord {
  return { prayers: {}, items: blankItems(), notes: "" };
}

function normalizeDay(value: unknown): DayRecord | null {
  if (!isObject(value)) return null;
  const prayersSource = isObject(value["prayers"]) ? value["prayers"] : {};
  const itemSource = isObject(value["items"]) ? value["items"] : {};
  const prayers: Partial<Record<PrayerId, PrayerStatus>> = {};
  const items = blankItems();

  for (const prayer of PRAYERS) {
    const status = prayersSource[prayer.id];
    if (status !== undefined) {
      if (!isPrayerStatus(status)) return null;
      prayers[prayer.id] = status;
    }
  }

  for (const item of DAILY_ITEMS) {
    const checked = itemSource[item.id];
    if (checked !== undefined && typeof checked !== "boolean") return null;
    items[item.id] = checked === true;
  }

  return {
    prayers,
    items,
    notes: typeof value["notes"] === "string" ? value["notes"].slice(0, 1000) : "",
  };
}

export function parseTrackerBackup(input: unknown): TrackerState | null {
  if (!isObject(input)) return null;
  if (input["schemaVersion"] !== undefined && input["schemaVersion"] !== 1) return null;
  const source = input["state"] === undefined ? input : input["state"];
  if (!isObject(source) || !isObject(source["days"]) || !isObject(source["makeup"])) return null;

  const days: Record<string, DayRecord> = {};
  for (const [dateKey, value] of Object.entries(source["days"])) {
    if (!isValidDateKey(dateKey)) return null;
    const day = normalizeDay(value);
    if (!day) return null;
    days[dateKey] = day;
  }

  const makeupSource = source["makeup"];
  const makeup: Record<PrayerId, number> = { fajr: 0, zuhr: 0, asr: 0, maghrib: 0, isha: 0 };
  for (const prayer of PRAYERS) {
    const count = makeupSource[prayer.id];
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) return null;
    makeup[prayer.id] = count;
  }

  const undoSource = source["undo"];
  const undo = Array.isArray(undoSource) ? undoSource.filter(isPrayerId) : [];
  return {
    days,
    makeup,
    undo,
    sampleMode: source["sampleMode"] === true,
  };
}

export function getMissedCounts(state: TrackerState): Record<PrayerId, number> {
  const missed: Record<PrayerId, number> = { fajr: 0, zuhr: 0, asr: 0, maghrib: 0, isha: 0 };
  for (const day of Object.values(state.days)) {
    for (const prayer of PRAYERS) {
      if (day.prayers[prayer.id] === "missed") missed[prayer.id] += 1;
    }
  }
  return missed;
}

export function getPendingMissed(state: TrackerState): Record<PrayerId, number> {
  const missed = getMissedCounts(state);
  return {
    fajr: Math.max(0, missed.fajr - state.makeup.fajr),
    zuhr: Math.max(0, missed.zuhr - state.makeup.zuhr),
    asr: Math.max(0, missed.asr - state.makeup.asr),
    maghrib: Math.max(0, missed.maghrib - state.makeup.maghrib),
    isha: Math.max(0, missed.isha - state.makeup.isha),
  };
}

export function updatePrayer(
  state: TrackerState,
  dateKey: string,
  prayer: PrayerId,
  status: PrayerStatus | "unmarked",
): TrackerState {
  const current = state.days[dateKey] ?? { prayers: {}, items: blankItems(), notes: "" };
  const prayers = { ...current.prayers };
  if (status === "unmarked") delete prayers[prayer];
  else prayers[prayer] = status;
  return {
    ...state,
    sampleMode: false,
    days: { ...state.days, [dateKey]: { ...current, prayers } },
  };
}

export function updateDailyItem(
  state: TrackerState,
  dateKey: string,
  item: DailyItemId,
  checked: boolean,
): TrackerState {
  const current = state.days[dateKey] ?? { prayers: {}, items: blankItems(), notes: "" };
  return {
    ...state,
    sampleMode: false,
    days: { ...state.days, [dateKey]: { ...current, items: { ...current.items, [item]: checked } } },
  };
}

export function updateNotes(state: TrackerState, dateKey: string, notes: string): TrackerState {
  const current = state.days[dateKey] ?? { prayers: {}, items: blankItems(), notes: "" };
  return {
    ...state,
    sampleMode: false,
    days: { ...state.days, [dateKey]: { ...current, notes: notes.slice(0, 1000) } },
  };
}

export function recordMakeup(state: TrackerState, prayer: PrayerId): TrackerState {
  if (getPendingMissed(state)[prayer] < 1) return state;
  return {
    ...state,
    sampleMode: false,
    makeup: { ...state.makeup, [prayer]: state.makeup[prayer] + 1 },
    undo: [...state.undo, prayer],
  };
}

export function undoLastMakeup(state: TrackerState): TrackerState {
  const prayer = state.undo.at(-1);
  if (!prayer || state.makeup[prayer] < 1) return state;
  return {
    ...state,
    sampleMode: false,
    makeup: { ...state.makeup, [prayer]: state.makeup[prayer] - 1 },
    undo: state.undo.slice(0, -1),
  };
}

function startOfPeriod(dateKey: string, period: SummaryPeriod): string {
  const date = dateFromKey(dateKey);
  if (period === "month") return localDateKey(new Date(date.getFullYear(), date.getMonth(), 1, 12));
  const mondayOffset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - mondayOffset);
  return localDateKey(date);
}

function endOfPeriod(dateKey: string, period: SummaryPeriod): string {
  const date = dateFromKey(dateKey);
  if (period === "month") return localDateKey(new Date(date.getFullYear(), date.getMonth() + 1, 0, 12));
  const mondayOffset = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() + (6 - mondayOffset));
  return localDateKey(date);
}

export function getPeriodDates(period: SummaryPeriod, anchorDate: string, today: string): string[] {
  const start = startOfPeriod(anchorDate, period);
  const end = endOfPeriod(anchorDate, period);
  const yesterday = addDays(today, -1);
  const finalDate = end < yesterday ? end : yesterday;
  if (finalDate < start) return [];
  const dates: string[] = [];
  for (let date = start; date <= finalDate; date = addDays(date, 1)) dates.push(date);
  return dates;
}

function blankStatusCounts(): Record<PrayerStatus, number> {
  return { with_jamat: 0, without_jamat: 0, home_on_time: 0, home_qaza: 0, missed: 0 };
}

function sumCounts(counts: Record<PrayerStatus, number>, statuses: PrayerStatus[]): number {
  return statuses.reduce((sum, status) => sum + counts[status], 0);
}

export function buildPeriodSummary(
  state: TrackerState,
  period: SummaryPeriod,
  anchorDate: string,
  today: string,
): PeriodSummary {
  const pastDates = getPeriodDates(period, anchorDate, today);
  const periodStart = startOfPeriod(anchorDate, period);
  const periodEnd = endOfPeriod(anchorDate, period);
  const includesToday = today >= periodStart && today <= periodEnd;
  const todayRecord = includesToday ? state.days[today] : undefined;
  const todayMarkedCount = includesToday
    ? PRAYERS.reduce((count, prayer) => count + (todayRecord?.prayers[prayer.id] === undefined ? 0 : 1), 0)
    : 0;
  const dates = includesToday ? [...pastDates, today] : pastDates;
  const denominator = pastDates.length * PRAYERS.length + todayMarkedCount;
  const pending = getPendingMissed(state);
  const countsByPrayer = new Map<PrayerId, Record<PrayerStatus, number>>();
  for (const prayer of PRAYERS) countsByPrayer.set(prayer.id, blankStatusCounts());

  for (const date of dates) {
    const day = state.days[date];
    if (!day) continue;
    for (const prayer of PRAYERS) {
      const status = day.prayers[prayer.id];
      if (status) {
        const counts = countsByPrayer.get(prayer.id);
        if (counts) counts[status] += 1;
      }
    }
  }

  const rows: PrayerSummaryRow[] = PRAYERS.map((prayer) => {
    const counts = countsByPrayer.get(prayer.id) ?? blankStatusCounts();
    const offered = sumCounts(counts, DONE_STATUSES);
    const prayerDenominator =
      pastDates.length + (todayRecord?.prayers[prayer.id] === undefined ? 0 : 1);
    return {
      prayer: prayer.id,
      counts,
      makeup: state.makeup[prayer.id],
      pending: pending[prayer.id],
      percent: prayerDenominator === 0 ? 0 : (offered / prayerDenominator) * 100,
    };
  });

  const totals = blankStatusCounts();
  for (const counts of countsByPrayer.values()) {
    for (const status of PRAYER_STATUSES) totals[status.id] += counts[status.id];
  }

  const itemSummaries: DailyItemSummary[] = DAILY_ITEMS.map((item) => {
    const count = dates.reduce((sum, date) => sum + (state.days[date]?.items[item.id] === true ? 1 : 0), 0);
    const percent =
      item.id === "supplications_travel" || item.id === "supplications_other" || dates.length === 0
        ? null
        : (count / dates.length) * 100;
    return { item: item.id, count, percent };
  });

  const periodOffered = sumCounts(totals, DONE_STATUSES);
  const periodOnTime = sumCounts(totals, ON_TIME_STATUSES);
  const periodJamat = totals.with_jamat;
  const totalMakeup = PRAYERS.reduce((sum, prayer) => sum + state.makeup[prayer.id], 0);
  const totalPending = PRAYERS.reduce((sum, prayer) => sum + pending[prayer.id], 0);
  const totalCounts = totals;
  const totalRow: PrayerSummaryRow = {
    prayer: "total",
    counts: totalCounts,
    makeup: totalMakeup,
    pending: totalPending,
    percent: denominator === 0 ? 0 : (periodOffered / denominator) * 100,
  };
  const allTrackedOffered = Object.values(state.days).reduce((sum, day) => {
    return sum + PRAYERS.reduce((prayerSum, prayer) => {
      const status = day.prayers[prayer.id];
      return prayerSum + (status && DONE_STATUSES.includes(status) ? 1 : 0);
    }, 0);
  }, 0);

  return {
    dates,
    dayCount: dates.length,
    denominator,
    prayerPercent: denominator === 0 ? 0 : (periodOffered / denominator) * 100,
    onTimePercent: denominator === 0 ? 0 : (periodOnTime / denominator) * 100,
    jamatPercent: denominator === 0 ? 0 : (periodJamat / denominator) * 100,
    totalOffered: allTrackedOffered + totalMakeup,
    rows: [...rows, totalRow],
    items: itemSummaries,
  };
}

function dayNeedsAttention(day: DayRecord | undefined, pending: Record<PrayerId, number>): boolean {
  if (!day) return true;
  return PRAYERS.some((prayer) => {
    const status = day.prayers[prayer.id];
    return status === undefined || (status === "missed" && pending[prayer.id] > 0);
  });
}

export function getIncompleteDates(state: TrackerState, today: string): string[] {
  const firstTrackedDate = Object.keys(state.days).sort()[0] ?? today;
  if (!firstTrackedDate || firstTrackedDate > today) return [];
  const pending = getPendingMissed(state);
  const dates: string[] = [];
  for (let date = firstTrackedDate; date < today; date = addDays(date, 1)) {
    if (dayNeedsAttention(state.days[date], pending)) dates.push(date);
  }
  return dates;
}

export function getOldestIncompleteDate(state: TrackerState, today: string): string | null {
  return getIncompleteDates(state, today)[0] ?? null;
}

export function getAttentionDatesForWeek(state: TrackerState, anchorDate: string, today: string): string[] {
  const weekDates = new Set(getPeriodDates("week", anchorDate, today));
  return getIncompleteDates(state, today).filter((date) => weekDates.has(date));
}

export function makeSampleData(today: string): TrackerState {
  const state = createEmptyTracker();
  const statusCycle: PrayerStatus[] = ["with_jamat", "without_jamat", "home_on_time", "home_qaza", "missed"];
  for (let dayIndex = 0; dayIndex < 30; dayIndex += 1) {
    const date = addDays(today, dayIndex - 29);
    const prayers: Partial<Record<PrayerId, PrayerStatus>> = {};
    PRAYERS.forEach((prayer, prayerIndex) => {
      if (dayIndex % 11 === 0 && prayerIndex === 4) return;
      prayers[prayer.id] = statusCycle[(dayIndex + prayerIndex * 2) % statusCycle.length] ?? "with_jamat";
    });
    const items = blankItems();
    DAILY_ITEMS.forEach((item, itemIndex) => {
      items[item.id] = (dayIndex + itemIndex) % (itemIndex < 4 ? 3 : 7) === 0;
    });
    state.days[date] = {
      prayers,
      items,
      notes: dayIndex === 14 ? "A steady middle-of-month rhythm." : "",
    };
  }
  state.makeup = { fajr: 1, zuhr: 2, asr: 1, maghrib: 1, isha: 2 };
  state.undo = ["fajr", "zuhr", "zuhr", "asr", "maghrib", "isha", "isha"];
  state.sampleMode = true;
  return state;
}

export function createBackupText(state: TrackerState, exportedAt: string): string {
  return JSON.stringify({ schemaVersion: 1, exportedAt, state }, null, 2);
}

export function getPrayerStatusLabel(status: PrayerStatus | undefined): string {
  return PRAYER_STATUSES.find((option) => option.id === status)?.label ?? "Unmarked";
}