import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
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
  createEmptyDayRecord,
  dateFromKey,
  getAttentionDatesForWeek,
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
  type PrayerId,
  type PrayerStatus,
  type DayRecord,
  type SummaryPeriod,
  type TrackerState,
} from "@/lib/prayer-tracker";
import { registerOfflineApp } from "@/lib/register-offline";

const STORAGE_KEY = "salah-tracker/v1";
const THEME_KEY = "salah-tracker/theme";

function loadTracker(): TrackerState {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (!saved) return createEmptyTracker();
  const parsed = parseTrackerBackup(JSON.parse(saved));
  if (parsed) return parsed;
  throw new Error("Saved records could not be read.");
}

function saveTracker(state: TrackerState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function copyDayRecord(record: DayRecord | undefined): DayRecord {
  if (!record) return createEmptyDayRecord();
  return {
    prayers: { ...record.prayers },
    items: { ...record.items },
    notes: record.notes,
  };
}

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
  const [draft, setDraft] = useState<DayRecord>(() => createEmptyDayRecord());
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
  const [navigationConfirmOpen, setNavigationConfirmOpen] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [developerToolsEnabled, setDeveloperToolsEnabled] = useState(false);
  const [feedback, setFeedback] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const currentDate = todayDateKey();
    setToday(currentDate);
    setSelectedDate(currentDate);
    setPeriodAnchor(currentDate);
    let loaded = createEmptyTracker();
    try {
      loaded = loadTracker();
      setTracker(loaded);
    } catch {
      setFeedback("Saved records could not be read. You can restore a JSON backup.");
    }
    setDraft(copyDayRecord(loaded.days[currentDate]));
    setDeveloperToolsEnabled(new URLSearchParams(window.location.search).get("dev") === "1");
    setReady(true);
    const savedTheme = window.localStorage.getItem(THEME_KEY);
    const storedTheme = savedTheme === "dark" ? "dark" : "light";
    setTheme(storedTheme);
    document.documentElement.classList.toggle("dark", storedTheme === "dark");
    setThemeReady(true);
    registerOfflineApp();
  }, []);

  useEffect(() => {
    if (!themeReady) return;
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme, themeReady]);

  const savedRecord = tracker.days[selectedDate];
  const draftDirty =
    selectedDate.length > 0 &&
    JSON.stringify(draft) !== JSON.stringify(savedRecord ?? createEmptyDayRecord());

  useEffect(() => {
    if (!draftDirty) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [draftDirty]);

  const pending = useMemo(() => getPendingMissed(tracker), [tracker]);
  const oldestIncomplete = useMemo(
    () => (today ? getOldestIncompleteDate(tracker, today) : null),
    [today, tracker],
  );
  const markedPrayerCount = PRAYERS.reduce(
    (count, prayer) => count + (draft.prayers[prayer.id] === undefined ? 0 : 1),
    0,
  );
  const summary = useMemo(
    () => (today && periodAnchor ? buildPeriodSummary(tracker, period, periodAnchor, today) : null),
    [period, periodAnchor, today, tracker],
  );

  function updateTheme() {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  }

  function persistTrackerState(next: TrackerState): boolean {
    try {
      saveTracker(next);
      setTracker(next);
      setFeedback("");
      return true;
    } catch {
      setFeedback("This browser could not save your changes. Export a backup before leaving.");
      return false;
    }
  }

  function saveDailyEntry(): boolean {
    const next = {
      ...tracker,
      days: { ...tracker.days, [selectedDate]: copyDayRecord(draft) },
      sampleMode: false,
    };
    if (!persistTrackerState(next)) return false;
    const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    setSavedAt(time);
    toast.success(`Entry saved for ${format(dateFromKey(selectedDate), "EEE, d MMM yyyy")}`);
    return true;
  }

  function editDraft(update: (current: DayRecord) => DayRecord) {
    setDraft((current) => update(current));
    setSavedAt(null);
  }

  function navigateToDate(date: string) {
    if (date === selectedDate) return;
    setSelectedDate(date);
    setDraft(copyDayRecord(tracker.days[date]));
    setSavedAt(null);
  }

  function requestNavigation(action: () => void) {
    if (!draftDirty) {
      action();
      return;
    }
    setPendingNavigation(() => action);
    setNavigationConfirmOpen(true);
  }

  function resolveNavigation(choice: "save" | "discard") {
    const action = pendingNavigation;
    if (choice === "save") {
      if (!saveDailyEntry()) return;
    } else {
      setDraft(copyDayRecord(tracker.days[selectedDate]));
      setSavedAt(null);
    }
    setNavigationConfirmOpen(false);
    setPendingNavigation(null);
    action?.();
  }

  function cancelNavigation() {
    setNavigationConfirmOpen(false);
    setPendingNavigation(null);
  }

  function recordImmediateMakeup(prayer: PrayerId) {
    const next = recordMakeup(tracker, prayer);
    if (next === tracker || !persistTrackerState(next)) return;
    const label = PRAYERS.find((entry) => entry.id === prayer)?.label ?? prayer;
    toast.success(`Makeup recorded for ${label}`);
  }

  function undoImmediateMakeup() {
    const prayer = tracker.undo.at(-1);
    const next = undoLastMakeup(tracker);
    if (next === tracker || !persistTrackerState(next)) return;
    const label = PRAYERS.find((entry) => entry.id === prayer)?.label;
    toast.success(label ? `Last makeup undone for ${label}` : "Last makeup undone");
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

  async function restoreBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    try {
      const parsed = parseTrackerBackup(JSON.parse(await file.text()));
      if (!parsed) {
        setFeedback("That file is not a valid Salah Tracker backup.");
        return;
      }
      const hasEntries = Object.keys(tracker.days).length > 0 || draftDirty;
      if (hasEntries && !window.confirm("Replace saved records and discard any unsaved changes with this backup?")) return;
      if (!persistTrackerState(parsed)) return;
      setDraft(copyDayRecord(parsed.days[selectedDate]));
      setSavedAt(null);
      setFeedback("Backup restored.");
    } catch {
      setFeedback("That file could not be opened. Choose a valid JSON backup.");
    }
  }

  function loadSampleData() {
    const sample = makeSampleData(today);
    if (!persistTrackerState(sample)) return;
    setPeriodAnchor(today);
    setSelectedDate(today);
    setDraft(copyDayRecord(sample.days[today]));
    setSavedAt(null);
    setSampleOpen(false);
    setFeedback("Sample records loaded.");
  }

  function clearSampleData() {
    if (!window.confirm("Clear the sample records from this device and discard any unsaved changes?")) return;
    const empty = createEmptyTracker();
    if (!persistTrackerState(empty)) return;
    setDraft(createEmptyDayRecord());
    setSavedAt(null);
    setFeedback("Sample records cleared.");
  }

  function goToOldestIncomplete() {
    if (!oldestIncomplete) return;
    requestNavigation(() => {
      setActiveTab("daily");
      navigateToDate(oldestIncomplete);
    });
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
              <span className="text-xs font-semibold uppercase">Daily rhythm</span>
            </div>
            <h1 className="font-display text-3xl font-semibold leading-tight">Salah Tracker</h1>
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
              if ((value === "daily" || value === "summary") && value !== activeTab) {
                const nextTab = value;
                requestNavigation(() => setActiveTab(nextTab));
              }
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
                onClick={() => requestNavigation(() => navigateToDate(addDays(selectedDate, -1)))}
                aria-label="Previous day"
                title="Previous day"
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <div className="min-w-0 flex-1 text-center">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  {selectedDate === today ? "Today" : "Selected date"}
                </p>
                <p className="font-display text-lg font-medium sm:text-xl">
                  {format(dateFromKey(selectedDate), "EEE, d MMM yyyy")}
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
                      if (date) {
                        const nextDate = localDateKey(date);
                        requestNavigation(() => navigateToDate(nextDate));
                      }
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
                onClick={() => requestNavigation(() => navigateToDate(addDays(selectedDate, 1)))}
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
                  <p className="text-xs font-semibold uppercase text-primary">Daily worship</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 id="prayers-heading" className="font-display text-2xl font-semibold">Prayers</h2>
                    {draftDirty ? (
                      <span className="rounded-sm bg-secondary px-2 py-1 text-xs font-semibold text-secondary-foreground">
                        Unsaved changes
                      </span>
                    ) : null}
                  </div>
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
                    label={prayer.label}
                    value={draft.prayers[prayer.id]}
                    onChange={(status) => {
                      editDraft((current) => {
                        const prayers = { ...current.prayers };
                        if (status === "unmarked") delete prayers[prayer.id];
                        else prayers[prayer.id] = status;
                        return { ...current, prayers };
                      });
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
                  onClick={undoImmediateMakeup}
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
                  <p className="text-xs font-semibold uppercase text-muted-foreground">Daily practice</p>
                  <h2 id="daily-items-heading" className="font-display text-xl font-semibold">Manzil &amp; Duas</h2>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                {DAILY_ITEMS.map((item) => (
                  <div key={item.id} className="flex min-h-12 items-center gap-3 border-b border-border py-2.5">
                    <Checkbox
                      id={`item-${item.id}`}
                      className="size-6 rounded-md"
                checked={draft.items[item.id]}
                      onCheckedChange={(checked) => {
                      editDraft((current) => ({
                        ...current,
                        items: { ...current.items, [item.id]: checked === true },
                      }));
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
                value={draft.notes}
                onChange={(event) => editDraft((current) => ({ ...current, notes: event.target.value.slice(0, 1000) }))}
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
            <div className="mt-5">
              <Button
                className={`h-12 w-full rounded-lg ${draftDirty ? "ring-2 ring-secondary" : ""}`}
                disabled={!draftDirty}
                onClick={saveDailyEntry}
              >
                Save {selectedDate === today ? "today's entry" : "entry"}
              </Button>
              {savedAt ? (
                <p role="status" aria-live="polite" className="mt-2 text-center text-sm font-medium text-primary">
                  Saved ✓ at {savedAt}
                </p>
              ) : null}
            </div>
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
            onOpenWeek={(date) => {
              requestNavigation(() => {
                setActiveTab("daily");
                navigateToDate(date);
              });
            }}
          />
        )}

        {developerToolsEnabled ? (
          <details className="mt-8 border-t border-border pt-4">
            <summary className="cursor-pointer font-semibold">Developer tools</summary>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" className="h-11 rounded-lg" onClick={() => setSampleOpen(true)}>
                <BookOpen aria-hidden="true" />
                Load sample data
              </Button>
              <Button
                variant="ghost"
                className="h-11 rounded-lg text-muted-foreground"
                onClick={clearSampleData}
                disabled={!tracker.sampleMode}
              >
                Clear sample data
              </Button>
            </div>
          </details>
        ) : null}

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
                    recordImmediateMakeup(prayer.id);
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

        <Dialog open={navigationConfirmOpen} onOpenChange={(open) => {
          if (!open) cancelNavigation();
          else setNavigationConfirmOpen(true);
        }}>
          <DialogContent className="rounded-lg sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-display text-2xl">Unsaved changes</DialogTitle>
              <DialogDescription>You have unsaved changes. Save, Discard or Cancel.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" className="h-11 rounded-lg" onClick={() => resolveNavigation("discard")}>
                Discard
              </Button>
              <Button variant="ghost" className="h-11 rounded-lg" onClick={cancelNavigation}>
                Cancel
              </Button>
              <Button className="h-11 rounded-lg" onClick={() => resolveNavigation("save")}>
                Save
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={sampleOpen} onOpenChange={setSampleOpen}>
          <DialogContent className="rounded-lg sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-display text-2xl">Load sample records?</DialogTitle>
              <DialogDescription>
                Review the warning before loading the sample month.
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p><strong>Warning:</strong> Loading sample data REPLACES all current saved records and unsaved changes.</p>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" className="h-11 rounded-lg" onClick={() => setSampleOpen(false)}>
                Cancel
              </Button>
              <Button variant="destructive" className="h-11 rounded-lg" onClick={loadSampleData}>Load sample data</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </main>
  );
}

function PrayerSelector({
  label,
  value,
  onChange,
}: {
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
  onOpenWeek,
}: {
  period: SummaryPeriod;
  setPeriod: (period: SummaryPeriod) => void;
  periodAnchor: string;
  setPeriodAnchor: (date: string) => void;
  today: string;
  summary: ReturnType<typeof buildPeriodSummary>;
  tracker: TrackerState;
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
                  <p className="text-xs font-semibold uppercase text-primary">Your record</p>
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
              aria-label={`Open week: ${attentionCount} ${attentionCount === 1 ? "day needs" : "days need"} attention`}
            >
              <AlertTriangle aria-hidden="true" />
              {attentionCount} {attentionCount === 1 ? "day needs attention" : "days need attention"}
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
        <div className="hidden rounded-lg border border-border bg-card sm:block">
          <table className="w-full table-fixed border-collapse text-xs sm:text-sm">
            <thead className="bg-muted text-left text-xs font-semibold text-muted-foreground">
              <tr>
                <th className="w-[20%] bg-muted px-2 py-3">Prayer</th>
                <th className="px-1 py-3 text-center">Jamat</th>
                <th className="px-1 py-3 text-center">Solo</th>
                <th className="px-1 py-3 text-center">Home</th>
                <th className="px-1 py-3 text-center">Qaza</th>
                <th className="px-1 py-3 text-center">Missed</th>
                <th className="px-1 py-3 text-center">Makeup</th>
                <th className="px-1 py-3 text-center">Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {countsByPrayer.map((row) => {
                const prayer = PRAYERS.find((entry) => entry.id === row.prayer);
                const isTotal = row.prayer === "total";
                return (
                  <tr key={row.prayer} className={isTotal ? "bg-secondary/60 font-semibold" : ""}>
                    <th className="px-2 py-3 text-left">
                      {isTotal ? "Total" : prayer?.label}
                    </th>
                    <td className="px-1 py-3 text-center tabular-nums">{row.counts.with_jamat}</td>
                    <td className="px-1 py-3 text-center tabular-nums">{row.counts.without_jamat}</td>
                    <td className="px-1 py-3 text-center tabular-nums">{row.counts.home_on_time}</td>
                    <td className="px-1 py-3 text-center tabular-nums">{row.counts.home_qaza}</td>
                    <td className="px-1 py-3 text-center tabular-nums">{row.counts.missed}</td>
                    <td className="px-1 py-3 text-center tabular-nums">{row.makeup}</td>
                    <td className="px-1 py-3 text-center tabular-nums">{row.pending}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="grid gap-3 sm:hidden">
          {countsByPrayer.map((row) => {
            const prayer = PRAYERS.find((entry) => entry.id === row.prayer);
            const isTotal = row.prayer === "total";
            const values: [string, number][] = [
              ["Jamat", row.counts.with_jamat],
              ["Solo", row.counts.without_jamat],
              ["Home", row.counts.home_on_time],
              ["Qaza", row.counts.home_qaza],
              ["Missed", row.counts.missed],
              ["Makeup", row.makeup],
              ["Pending", row.pending],
            ];
            return (
              <article
                key={row.prayer}
                className={`rounded-lg border p-3 ${isTotal ? "border-primary bg-secondary/60" : "border-border bg-card"}`}
              >
                <h4 className="font-display text-lg font-semibold">{isTotal ? "Total" : prayer?.label}</h4>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
                  {values.map(([label, value]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{label}</dt>
                      <dd className="font-semibold tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            );
          })}
        </div>
      </section>

      <section className="mb-8" aria-labelledby="manzil-summary-heading">
        <div className="mb-3">
          <p className="text-xs font-semibold uppercase text-primary">Daily practice</p>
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
      <p className="text-xs font-semibold uppercase text-muted-foreground">{label}</p>
      <p className="my-1 font-display text-3xl font-semibold tabular-nums">{Math.round(value)}%</p>
      <Progress value={value} className="h-1.5" aria-label={`${label} ${Math.round(value)} percent`} />
    </div>
  );
}
