import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Moon,
  Sun,
  Undo2,
  Upload,
} from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DAILY_ITEMS,
  PRAYERS,
  PRAYER_STATUSES,
  addDays,
  buildPeriodSummary,
  createBackupText,
  createEmptyTracker,
  dateFromKey,
  getAttentionDatesForWeek,
  getIncompleteDates,
  getOldestIncompleteDate,
  getPendingMissed,
  isPrayerStatus,
  localDateKey,
  makeSampleData,
  parseTrackerBackup,
  recordMakeup,
  shiftPeriod,
  todayDateKey,
  undoLastMakeup,
  updateDailyItem,
  updateNotes,
  updatePrayer,
  type PrayerId,
  type PrayerStatus,
  type SummaryPeriod,
  type TrackerState,
} from "@/lib/prayer-tracker";
import { registerOfflineApp } from "@/lib/register-offline";

const STORAGE_KEY = "salah-tracker/v1";
const THEME_KEY = "salah-tracker/theme";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Salah Tracker — Daily Prayer, Manzil & Duas" },
      {
        name: "description",
        content: "Record your five daily prayers, Manzil and Duas, then review weekly and monthly progress.",
      },
      { property: "og:title", content: "Salah Tracker — Daily Prayer, Manzil & Duas" },
      {
        property: "og:description",
        content: "A personal daily prayer, Manzil and Duas tracker with weekly and monthly summaries.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TrackerPage,
});

function TrackerPage() {
  const [tracker, setTracker] = useState<TrackerState>(() => createEmptyTracker());
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [activeTab, setActiveTab] = useState<"daily" | "summary">("daily");
  const [period, setPeriod] = useState<SummaryPeriod>("week");
  const [periodAnchor, setPeriodAnchor] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [themeReady, setThemeReady] = useState(false);
  const [makeupOpen, setMakeupOpen] = useState(false);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const currentDate = todayDateKey();
    setToday(currentDate);
    setSelectedDate(currentDate);
    setPeriodAnchor(currentDate);
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = parseTrackerBackup(JSON.parse(saved));
        if (parsed) setTracker(parsed);
      } catch {
        setFeedback("Saved records could not be read. You can restore a JSON backup.");
      }
    }
    setReady(true);
    const savedTheme = window.localStorage.getItem(THEME_KEY);
    const storedTheme = savedTheme === "dark" ? "dark" : "light";
    setTheme(storedTheme);
    document.documentElement.classList.toggle("dark", storedTheme === "dark");
    setThemeReady(true);
    registerOfflineApp();
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tracker));
    } catch {
      setFeedback("This browser could not save your changes. Export a backup before leaving.");
    }
  }, [ready, tracker]);

  useEffect(() => {
    if (!themeReady) return;
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme, themeReady]);

  const pending = useMemo(() => getPendingMissed(tracker), [tracker]);
  const oldestIncomplete = useMemo(
    () => (today ? getOldestIncompleteDate(tracker, today) : null),
    [today, tracker],
  );
  const dailyRecord = tracker.days[selectedDate];
  const markedPrayerCount = PRAYERS.reduce(
    (count, prayer) => count + (dailyRecord?.prayers[prayer.id] === undefined ? 0 : 1),
    0,
  );
  const summary = useMemo(
    () => (today && periodAnchor ? buildPeriodSummary(tracker, period, periodAnchor, today) : null),
    [period, periodAnchor, today, tracker],
  );

  function updateTheme() {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  }

  function saveBackup() {
    const fileContents = createBackupText(tracker, new Date().toISOString());
    const downloadUrl = URL.createObjectURL(new Blob([fileContents], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `salah-tracker-${today || "backup"}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    setFeedback("JSON backup downloaded.");
  }

  async function restoreBackup(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    try {
      const parsed = parseTrackerBackup(JSON.parse(await file.text()));
      if (!parsed) {
        setFeedback("That file is not a valid Salah Tracker backup.");
        return;
      }
      const hasEntries = Object.keys(tracker.days).length > 0;
      if (hasEntries && !window.confirm("Replace the records on this device with this backup?")) return;
      setTracker(parsed);
      setFeedback("Backup restored.");
    } catch {
      setFeedback("That file could not be opened. Choose a valid JSON backup.");
    }
  }

  function loadSampleData() {
    setTracker(makeSampleData(today));
    setPeriodAnchor(today);
    setSelectedDate(today);
    setSampleOpen(false);
    setFeedback("Sample records loaded.");
  }

  function clearSampleData() {
    if (!window.confirm("Clear the sample records from this device?")) return;
    setTracker(createEmptyTracker());
    setFeedback("Sample records cleared.");
  }

  function goToOldestIncomplete() {
    if (!oldestIncomplete) return;
    setSelectedDate(oldestIncomplete);
    setActiveTab("daily");
  }

  if (!ready || !today || !selectedDate || !summary) {
    return <main className="min-h-screen bg-background" aria-label="Salah Tracker" />;
  }

  return (
    <main className="tracker-shell min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-4 pb-10 pt-5 sm:px-8 sm:pt-8">
        <header className="mb-6 flex items-start justify-between gap-3">
          <div>
            <div className="mb-2 flex items-center gap-2 text-primary">
              <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
                <BookOpen className="size-5" aria-hidden="true" />
              </span>
              <span className="text-xs font-semibold uppercase tracking-[0.12em]">Daily rhythm</span>
            </div>
            <h1 className="font-display text-3xl font-semibold leading-tight sm:text-4xl">Salah Tracker</h1>
          </div>
          <Button
            variant="outline"
            size="icon"
            className="mt-1 size-11 shrink-0 rounded-lg"
            onClick={updateTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
          >
            {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </Button>
        </header>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <Tabs
            value={activeTab}
            onValueChange={(value) => {
              if (value === "daily" || value === "summary") setActiveTab(value);
            }}
            className="w-full sm:w-auto"
          >
            <TabsList className="grid h-12 w-full grid-cols-2 rounded-lg bg-muted p-1 sm:w-64">
              <TabsTrigger value="daily" className="h-10 rounded-md text-sm">Daily</TabsTrigger>
              <TabsTrigger value="summary" className="h-10 rounded-md text-sm">Summary</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="flex w-full gap-2 sm:w-auto">
            <Button variant="outline" className="h-11 flex-1 rounded-lg px-3 sm:flex-none" onClick={saveBackup}>
              <ArrowDownToLine aria-hidden="true" />
              Export backup
            </Button>
            <Button
              variant="outline"
              className="h-11 flex-1 rounded-lg px-3 sm:flex-none"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload aria-hidden="true" />
              Import backup
            </Button>
            <input
              ref={fileInputRef}
              className="sr-only"
              type="file"
              accept="application/json,.json"
              aria-label="Choose a tracker backup"
              onChange={restoreBackup}
            />
          </div>
        </div>

        {feedback ? (
          <p role="status" aria-live="polite" className="mb-4 rounded-md bg-secondary px-3 py-2 text-sm text-secondary-foreground">
            {feedback}
          </p>
        ) : null}

        {activeTab === "daily" ? (
          <section aria-label="Daily prayer and dua tracker">
            <div className="mb-6 flex items-center justify-between gap-2 border-b border-border pb-4">
              <Button
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 rounded-lg"
                onClick={() => setSelectedDate((date) => addDays(date, -1))}
                aria-label="Previous day"
                title="Previous day"
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <div className="min-w-0 flex-1 text-center">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  {selectedDate === today ? "Today" : format(dateFromKey(selectedDate), "EEEE")}
                </p>
                <p className="truncate font-display text-xl font-medium sm:text-2xl">
                  {format(dateFromKey(selectedDate), "MMMM d, yyyy")}
                </p>
              </div>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-11 shrink-0 rounded-lg"
                    aria-label="Choose a date"
                    title="Choose a date"
                  >
                    <CalendarDays aria-hidden="true" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="center">
                  <Calendar
                    mode="single"
                    selected={dateFromKey(selectedDate)}
                    onSelect={(date) => {
                      if (date) setSelectedDate(localDateKey(date));
                    }}
                    disabled={(date) => localDateKey(date) > today}
                    initialFocus
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
              <Button
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 rounded-lg"
                onClick={() => setSelectedDate((date) => addDays(date, 1))}
                disabled={selectedDate >= today}
                aria-label="Next day"
                title="Next day"
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>

            <section className="mb-7" aria-labelledby="prayers-heading">
              <div className="mb-2 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.1em] text-primary">Daily worship</p>
                  <h2 id="prayers-heading" className="font-display text-2xl font-semibold">Prayers</h2>
                </div>
                <div className="min-w-24 text-right">
                  <span className="text-sm font-semibold">{markedPrayerCount} / 5</span>
                  <Progress value={(markedPrayerCount / 5) * 100} className="mt-1 h-1.5" aria-label={`${markedPrayerCount} of 5 prayers marked`} />
                </div>
              </div>

              <div className="divide-y divide-border border-y border-border">
                {PRAYERS.map((prayer) => (
                  <PrayerSelector
                    key={prayer.id}
                    prayer={prayer.id}
                    label={prayer.label}
                    value={dailyRecord?.prayers[prayer.id]}
                    onChange={(status) => {
                      setTracker((current) => updatePrayer(current, selectedDate, prayer.id, status));
                    }}
                  />
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button className="h-11 rounded-lg" onClick={() => setMakeupOpen(true)}>
                  <CirclePlus aria-hidden="true" />
                  Makeup
                </Button>
                <Button
                  variant="outline"
                  className="h-11 rounded-lg"
                  onClick={() => setTracker((current) => undoLastMakeup(current))}
                  disabled={tracker.undo.length === 0}
                >
                  <Undo2 aria-hidden="true" />
                  Undo last makeup
                </Button>
                <span className="ml-auto text-sm text-muted-foreground">
                  {Object.values(pending).reduce((sum, count) => sum + count, 0)} pending missed
                </span>
              </div>
            </section>

            <section className="mb-7" aria-labelledby="daily-items-heading">
              <div className="mb-3 flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-md bg-accent text-accent-foreground">
                  <Check className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">Daily practice</p>
                  <h2 id="daily-items-heading" className="font-display text-xl font-semibold">Manzil &amp; Duas</h2>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                {DAILY_ITEMS.map((item) => (
                  <div key={item.id} className="flex min-h-12 items-center gap-3 border-b border-border py-2.5">
                    <Checkbox
                      id={`item-${item.id}`}
                      className="size-6 rounded-md"
                      checked={dailyRecord?.items[item.id] ?? false}
                      onCheckedChange={(checked) => {
                        setTracker((current) => updateDailyItem(current, selectedDate, item.id, checked === true));
                      }}
                      aria-label={item.label}
                    />
                    <label htmlFor={`item-${item.id}`} className="min-w-0 flex-1 text-sm font-medium">
                      {item.label}
                    </label>
                  </div>
                ))}
              </div>
            </section>

            <section className="mb-6" aria-labelledby="notes-heading">
              <label id="notes-heading" htmlFor="daily-notes" className="mb-2 block font-display text-xl font-semibold">
                Notes
              </label>
              <textarea
                id="daily-notes"
                className="min-h-24 w-full resize-y rounded-lg border border-input bg-card px-3 py-3 text-base shadow-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                maxLength={1000}
                placeholder="A note for this day…"
                value={dailyRecord?.notes ?? ""}
                onChange={(event) => setTracker((current) => updateNotes(current, selectedDate, event.target.value))}
              />
            </section>

            <Button
              variant="outline"
              className="h-11 w-full justify-between rounded-lg border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto"
              onClick={goToOldestIncomplete}
              disabled={!oldestIncomplete}
            >
              <span className="inline-flex items-center gap-2">
                <AlertTriangle aria-hidden="true" />
                Go to missing week
              </span>
              {oldestIncomplete ? <ArrowRight aria-hidden="true" /> : <span className="text-xs">Caught up</span>}
            </Button>
          </section>
        ) : (
          <SummaryPanel
            period={period}
            setPeriod={setPeriod}
            periodAnchor={periodAnchor}
            setPeriodAnchor={setPeriodAnchor}
            today={today}
            summary={summary}
            tracker={tracker}
            onLoadSample={() => setSampleOpen(true)}
            onClearSample={clearSampleData}
            onOpenWeek={(date) => {
              setSelectedDate(date);
              setActiveTab("daily");
            }}
          />
        )}

        <Dialog open={makeupOpen} onOpenChange={setMakeupOpen}>
          <DialogContent className="max-h-[85vh] overflow-y-auto rounded-lg sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-display text-2xl">Makeup prayer</DialogTitle>
              <DialogDescription>Choose a prayer with a pending missed count.</DialogDescription>
            </DialogHeader>
            <div className="divide-y divide-border border-y border-border">
              {PRAYERS.map((prayer) => (
                <Button
                  key={prayer.id}
                  variant="ghost"
                  className="h-14 w-full justify-between rounded-none px-1"
                  disabled={pending[prayer.id] === 0}
                  onClick={() => {
                    setTracker((current) => recordMakeup(current, prayer.id));
                    setMakeupOpen(false);
                  }}
                >
                  <span className="font-medium">{prayer.label}</span>
                  <span className="text-sm text-muted-foreground">{pending[prayer.id]} pending</span>
                </Button>
              ))}
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={sampleOpen} onOpenChange={setSampleOpen}>
          <DialogContent className="rounded-lg sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-display text-2xl">Load sample records?</DialogTitle>
              <DialogDescription>
                This replaces the records currently saved on this device with a sample month.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" className="h-11 rounded-lg" onClick={() => setSampleOpen(false)}>
                Cancel
              </Button>
              <Button className="h-11 rounded-lg" onClick={loadSampleData}>Load sample data</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </main>
  );
}

function PrayerSelector({
  prayer,
  label,
  value,
  onChange,
}: {
  prayer: PrayerId;
  label: string;
  value: PrayerStatus | undefined;
  onChange: (status: PrayerStatus | "unmarked") => void;
}) {
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3 py-2.5 sm:grid-cols-[6rem_minmax(0,1fr)] sm:gap-5">
      <span className="font-semibold">{label}</span>
      <Select
        value={value ?? "unmarked"}
        onValueChange={(nextValue) => {
          if (nextValue === "unmarked" || isPrayerStatus(nextValue)) onChange(nextValue);
        }}
      >
        <SelectTrigger className="h-12 rounded-lg text-left" aria-label={`${label} prayer status`}>
          <SelectValue placeholder="Unmarked" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="unmarked">Unmarked</SelectItem>
          {PRAYER_STATUSES.map((status) => (
            <SelectItem key={status.id} value={status.id}>{status.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function SummaryPanel({
  period,
  setPeriod,
  periodAnchor,
  setPeriodAnchor,
  today,
  summary,
  tracker,
  onLoadSample,
  onClearSample,
  onOpenWeek,
}: {
  period: SummaryPeriod;
  setPeriod: (period: SummaryPeriod) => void;
  periodAnchor: string;
  setPeriodAnchor: (date: string) => void;
  today: string;
  summary: ReturnType<typeof buildPeriodSummary>;
  tracker: TrackerState;
  onLoadSample: () => void;
  onClearSample: () => void;
  onOpenWeek: (date: string) => void;
}) {
  const periodDates = useMemo(
    () => buildPeriodSummary(tracker, period, periodAnchor, today).dates,
    [period, periodAnchor, today, tracker],
  );
  const weekDates = useMemo(
    () =>
      period === "week"
        ? getAttentionDatesForWeek(tracker, periodAnchor, today)
        : [],
    [period, periodAnchor, today, tracker],
  );
  const firstOfPeriod = period === "week" ? addDays(periodAnchor, -((dateFromKey(periodAnchor).getDay() + 6) % 7)) : localDateKey(new Date(dateFromKey(periodAnchor).getFullYear(), dateFromKey(periodAnchor).getMonth(), 1, 12));
  const fullWeekEnd = period === "week" ? addDays(firstOfPeriod, 6) : "";
  const periodTitle = period === "month"
    ? format(dateFromKey(periodAnchor), "MMMM yyyy")
    : `${format(dateFromKey(firstOfPeriod), "MMM d")} – ${format(dateFromKey(fullWeekEnd), "MMM d, yyyy")}`;
  const countsByPrayer = summary.rows;
  const nonTotalRows = countsByPrayer.filter((row) => row.prayer !== "total");
  const metricCards = [
    { label: "Prayer %", value: summary.prayerPercent },
    { label: "On-time %", value: summary.onTimePercent },
    { label: "Jamat %", value: summary.jamatPercent },
  ];
  const attentionCount = weekDates.length;

  return (
    <section aria-label="Prayer and dua summary">
      <div className="mb-5 flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-primary">Your record</p>
          <h2 className="font-display text-3xl font-semibold">Summary</h2>
          <p className="mt-1 text-sm text-muted-foreground">{periodTitle} · {summary.dayCount} {summary.dayCount === 1 ? "day" : "days"} counted</p>
        </div>
        <Tabs
          value={period}
          onValueChange={(value) => {
            if (value === "week" || value === "month") setPeriod(value);
          }}
        >
          <TabsList className="h-11 w-full rounded-lg bg-muted p-1 sm:w-52">
            <TabsTrigger value="week" className="h-9 flex-1 rounded-md">Week</TabsTrigger>
            <TabsTrigger value="month" className="h-9 flex-1 rounded-md">Month</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="size-11 rounded-lg"
            onClick={() => setPeriodAnchor(shiftPeriod(periodAnchor, period, -1))}
            aria-label={`Previous ${period}`}
            title={`Previous ${period}`}
          >
            <ArrowLeft aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-11 rounded-lg"
            onClick={() => setPeriodAnchor(shiftPeriod(periodAnchor, period, 1))}
            disabled={periodAnchor >= today}
            aria-label={`Next ${period}`}
            title={`Next ${period}`}
          >
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {period === "week" && attentionCount > 0 ? (
            <Button
              variant="destructive"
              className="h-10 rounded-full px-3"
              onClick={() => onOpenWeek(weekDates[0] ?? today)}
              aria-label={`Open week with ${attentionCount} days needing attention`}
            >
              <AlertTriangle aria-hidden="true" />
              {attentionCount} need attention
            </Button>
          ) : null}
          <Button variant="outline" className="h-10 rounded-lg" onClick={onLoadSample}>
            <BookOpen aria-hidden="true" />
            Load sample data
          </Button>
          {tracker.sampleMode ? (
            <Button variant="ghost" className="h-10 rounded-lg text-muted-foreground" onClick={onClearSample}>
              Clear sample
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mb-7 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {metricCards.map((metric) => (
          <MetricCard key={metric.label} label={metric.label} value={metric.value} />
        ))}
      </div>

      <section className="mb-8" aria-labelledby="per-prayer-heading">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h3 id="per-prayer-heading" className="font-display text-xl font-semibold">Per-prayer completion</h3>
          <span className="text-xs text-muted-foreground">{summary.dayCount} days · {summary.denominator} prayers</span>
        </div>
        <div className="divide-y divide-border border-y border-border">
          {nonTotalRows.map((row) => {
            const prayer = PRAYERS.find((entry) => entry.id === row.prayer);
            if (!prayer) return null;
            return (
              <div key={row.prayer} className="grid grid-cols-[5rem_minmax(0,1fr)_3rem] items-center gap-3 py-3">
                <span className="text-sm font-semibold">{prayer.label}</span>
                <Progress value={row.percent} className="h-2" aria-label={`${prayer.label} ${Math.round(row.percent)} percent`} />
                <span className="text-right text-sm tabular-nums">{Math.round(row.percent)}%</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mb-8" aria-labelledby="counts-heading">
        <div className="mb-3">
          <h3 id="counts-heading" className="font-display text-xl font-semibold">Prayer counts</h3>
          <p className="text-sm text-muted-foreground">Makeup and pending counts are running totals.</p>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="min-w-[760px] border-collapse text-sm">
            <thead className="bg-muted text-left text-xs font-semibold text-muted-foreground">
              <tr>
                <th className="sticky left-0 bg-muted px-3 py-3">Prayer</th>
                <th className="px-3 py-3">With Jamat</th>
                <th className="px-3 py-3">Without Jamat</th>
                <th className="px-3 py-3">Home on time</th>
                <th className="px-3 py-3">Home qaza</th>
                <th className="px-3 py-3">Missed</th>
                <th className="px-3 py-3">Makeup</th>
                <th className="px-3 py-3">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {countsByPrayer.map((row) => {
                const prayer = PRAYERS.find((entry) => entry.id === row.prayer);
                const isTotal = row.prayer === "total";
                return (
                  <tr key={row.prayer} className={isTotal ? "bg-secondary/60 font-semibold" : ""}>
                    <th className={`sticky left-0 px-3 py-3 text-left ${isTotal ? "bg-secondary" : "bg-card"}`}>
                      {isTotal ? "Total" : prayer?.label}
                    </th>
                    <td className="px-3 py-3 tabular-nums">{row.counts.with_jamat}</td>
                    <td className="px-3 py-3 tabular-nums">{row.counts.without_jamat}</td>
                    <td className="px-3 py-3 tabular-nums">{row.counts.home_on_time}</td>
                    <td className="px-3 py-3 tabular-nums">{row.counts.home_qaza}</td>
                    <td className="px-3 py-3 tabular-nums">{row.counts.missed}</td>
                    <td className="px-3 py-3 tabular-nums">{row.makeup}</td>
                    <td className="px-3 py-3 tabular-nums">{row.pending}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mb-8" aria-labelledby="manzil-summary-heading">
        <div className="mb-3">
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-primary">Daily practice</p>
          <h3 id="manzil-summary-heading" className="font-display text-xl font-semibold">Manzil &amp; Duas</h3>
        </div>
        <div className="grid grid-cols-1 gap-x-7 sm:grid-cols-2">
          {summary.items.map((itemSummary) => {
            const item = DAILY_ITEMS.find((entry) => entry.id === itemSummary.item);
            if (!item) return null;
            return (
              <div key={itemSummary.item} className="border-b border-border py-3">
                <div className="mb-2 flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium">{item.label}</span>
                  <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                    {itemSummary.percent === null
                      ? `${itemSummary.count} times`
                      : `${itemSummary.count}/${summary.dayCount} · ${Math.round(itemSummary.percent)}%`}
                  </span>
                </div>
                {itemSummary.percent !== null ? (
                  <Progress value={itemSummary.percent} className="h-1.5" aria-label={`${item.label} ${Math.round(itemSummary.percent)} percent`} />
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <p className="border-t border-border pt-4 text-sm text-muted-foreground">
        Total offered prayers, including makeup: <span className="font-semibold text-foreground">{summary.totalOffered}</span>
      </p>
      {periodDates.length === 0 ? <p className="sr-only">No days in this period have elapsed.</p> : null}
    </section>
  );
}

function MetricCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-card p-3.5 sm:p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">{label}</p>
      <p className="my-1 font-display text-3xl font-semibold tabular-nums">{Math.round(value)}%</p>
      <Progress value={value} className="h-1.5" aria-label={`${label} ${Math.round(value)} percent`} />
    </div>
  );
}
