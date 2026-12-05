import RaceDayEntryModals from '../../src/dashboard/modals/RaceDayEntryModals';
import { useRaceDayHome } from '../../src/dashboard/logic/useRaceDayHome';
import { DeviceEventEmitter } from 'react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import RaceDayHeader from '../../features/raceday/components/RaceDayHeader';
import RaceDayVehicleCard from '../../features/raceday/components/RaceDayVehicleCard';
import RaceDayBottomActions from '../../features/raceday/components/RaceDayBottomActions';
import RaceDayPopup from '../../features/raceday/components/RaceDayPopup';
import RaceDayResultCard from '../../features/raceday/components/RaceDayResultCard';
import RaceDayTop5Popup from '../../features/raceday/components/RaceDayTop5Popup';
import RaceDayRaceResultsPopup from '../../features/raceday/components/RaceDayRaceResultsPopup';
import RaceDaySyncPopup from '../../features/raceday/components/RaceDaySyncPopup';
import RaceDayNotesPopup from '../../features/raceday/components/RaceDayNotesPopup';
import RaceDayRecentChangesPopup from '../../features/raceday/components/RaceDayRecentChangesPopup';
import RaceDayModeToggle from '../../features/raceday/components/RaceDayModeToggle';
import RaceDayPracticeCard from '../../features/raceday/components/RaceDayPracticeCard';
import RaceDayPracticeSessionsPopup from '../../features/raceday/components/RaceDayPracticeSessionsPopup';
import RaceDayPracticeDayPickerPopup from '../../features/raceday/components/RaceDayPracticeDayPickerPopup';
import RaceDayPracticeTrackCard from '../../features/raceday/components/RaceDayPracticeTrackCard';
import RaceDayLiveHeader from '../../features/raceday/components/RaceDayLiveHeader';
import RaceDaySyncStatusPopup, { mergeSyncProgress } from '../../features/raceday/components/RaceDaySyncStatusPopup';
import RaceDayAutoSyncOverlay from '../../features/raceday/components/RaceDayAutoSyncOverlay';
import RaceDayVehicleLinkPopup from '../../features/raceday/components/RaceDayVehicleLinkPopup';
import useLiveRcLiveFeed from '../../features/raceday/hooks/useLiveRcLiveFeed';
import { hydrateActiveRaceDay, endRaceDay, saveRaceDayEvent } from '../../features/raceday/lib/raceDayStorage';
import { getRaceDayRuns, getLatestRunForVehicle, getRunsForVehicleFromList } from '../../features/raceday/lib/raceDayResultStorage';
import { getRaceDayLineups } from '../../features/raceday/lib/raceDayLineupStorage';
import { saveRaceDayEventVehicleDriverName, saveRaceDayEventVehicleLink } from '../../features/raceday/lib/raceDayEventVehicleLinkStorage';
import {
  getRaceDaySelectedPracticeDay,
  getPracticeDayKey,
  getPracticeSummariesForVehiclesByDay,
  saveRaceDaySelectedPracticeDay,
  formatPracticeDayLabel,
} from '../../features/raceday/lib/raceDayPracticeDay';
import { getCompareFields, saveCompareFields, toggleCompareField } from '../../features/raceday/lib/raceDayCompare';
import { getTrackDisplayName, getTrackLiveRcUrl, getVehicleDisplayName, normalizeId } from '../../features/raceday/lib/raceDayModel';
import { syncLiveRcRaceDay } from '../../features/raceday/lib/liverc/liveRcSyncRunner';
import { syncLiveRcPracticeDay } from '../../features/raceday/lib/liverc/liveRcPracticeSyncRunner';
import { findEventByUrl } from '../../features/raceday/lib/liverc/liveRcEventFinder';
import { raceDayColors, raceDayStyles } from '../../features/raceday/styles/raceDayStyles';

function getStoredEventTitle(raceDay = {}) {
  return (
    raceDay?.eventTitle ||
    raceDay?.eventName ||
    raceDay?.selectedEventTitle ||
    raceDay?.liveRcEventTitle ||
    raceDay?.event?.title ||
    raceDay?.selectedEvent?.title ||
    ''
  );
}

function getStoredEventDateLabel(raceDay = {}) {
  return (
    raceDay?.eventDateLabel ||
    raceDay?.eventDate ||
    raceDay?.selectedEventDateLabel ||
    raceDay?.liveRcEventDateLabel ||
    raceDay?.event?.dateLabel ||
    raceDay?.selectedEvent?.dateLabel ||
    ''
  );
}

function getEventIdLabel(eventUrl = '') {
  const id = String(eventUrl || '').match(/[?&]id=(\d+)/i)?.[1];
  return id ? `LiveRC Event #${id}` : '';
}

export default function RaceDayDashboardScreen() {
  const router = useRouter();
  const raceDayEntry = useRaceDayHome({ router });
  const loadGeneration = useRef(0);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(null);
  const [track, setTrack] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [runs, setRuns] = useState([]);
  const [lineups, setLineups] = useState([]);
  const [compareFields, setCompareFields] = useState([]);
  const [resultsOpen, setResultsOpen] = useState(false);
  const [top5Open, setTop5Open] = useState(false);
  const [raceResultsOpen, setRaceResultsOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [changesOpen, setChangesOpen] = useState(false);
  const [dashboardMode, setDashboardMode] = useState('race');
  const [practiceSummaries, setPracticeSummaries] = useState({});
  const [practiceSessionsOpen, setPracticeSessionsOpen] = useState(false);
  const [practiceDayPickerOpen, setPracticeDayPickerOpen] = useState(false);
  const [selectedPracticeDay, setSelectedPracticeDay] = useState(null);
  const [selectedPracticeDayLabel, setSelectedPracticeDayLabel] = useState('');
  const [practiceRefreshing, setPracticeRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [autoSyncing, setAutoSyncing] = useState(false);
  const [autoSyncProgress, setAutoSyncProgress] = useState([]);
  const [vehicleLinkSessionItem, setVehicleLinkSessionItem] = useState(null);
  const [syncStatusOpen, setSyncStatusOpen] = useState(false);
  const [syncProgress, setSyncProgress] = useState([]);
  const [syncSummary, setSyncSummary] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [selectedPracticeVehicle, setSelectedPracticeVehicle] = useState(null);
  const [selectedRun, setSelectedRun] = useState(null);
  const pendingResultPopupRef = useRef('');
  const resultDismissTimerRef = useRef(null);
  const syncDismissResolverRef = useRef(null);
  const syncDismissTimerRef = useRef(null);
  const pendingPracticeDayRef = useRef(null);
  const practiceDismissTimerRef = useRef(null);
  const autoSyncRunningRef = useRef(false);
  const vehicleLinkDismissedRef = useRef(false);

  useEffect(() => () => {
    if (resultDismissTimerRef.current) clearTimeout(resultDismissTimerRef.current);
    if (syncDismissTimerRef.current) clearTimeout(syncDismissTimerRef.current);
    if (practiceDismissTimerRef.current) clearTimeout(practiceDismissTimerRef.current);
    syncDismissResolverRef.current?.();
  }, []);

  const trackName = getTrackDisplayName(track || {});
  const hasLiveRcEvent = Boolean(active?.eventUrl);
  const eventDateLabel = getStoredEventDateLabel(active);
  // Older RaceDay sessions may have an event URL without a separately saved
  // track URL. The live feed only needs the LiveRC origin, so the event URL is
  // a valid fallback and keeps those existing sessions connected.
  const liveRcSiteUrl = active?.siteUrl || getTrackLiveRcUrl(track || {}) || active?.eventUrl || '';
  const liveRcState = useLiveRcLiveFeed(liveRcSiteUrl, Boolean(active?.trackId));
  const vehicleLinkItem = useMemo(() => {
    const source = syncStatusOpen ? syncProgress : autoSyncProgress;
    return vehicleLinkSessionItem || source.find(
      (item) => item.status === 'needs-driver-name' || item.status === 'needs-selection'
    ) || null;
  }, [autoSyncProgress, syncProgress, syncStatusOpen, vehicleLinkSessionItem]);

  const latestRunsByVehicle = useMemo(() => {
    const map = new Map();
    vehicles.forEach((vehicle) => {
      const id = normalizeId(vehicle.id || vehicle.vehicleId);
      map.set(id, getLatestRunForVehicle(runs, id));
    });
    return map;
  }, [vehicles, runs]);

  const runsByVehicle = useMemo(() => {
    const map = new Map();
    vehicles.forEach((vehicle) => {
      const id = normalizeId(vehicle.id || vehicle.vehicleId);
      map.set(id, getRunsForVehicleFromList(runs, id));
    });
    return map;
  }, [vehicles, runs]);

  const lineupsByVehicle = useMemo(() => new Map(
    lineups.map((lineup) => [normalizeId(lineup?.vehicleId), lineup])
  ), [lineups]);

  const load = useCallback(async ({ showLoading = true } = {}) => {
    const generation = ++loadGeneration.current;
    if (showLoading) setLoading(true);
    const [{ active: raceDayRaw, track: nextTrack, vehicles: nextVehicles }, nextFields] = await Promise.all([
      hydrateActiveRaceDay(),
      getCompareFields(),
    ]);

    let raceDay = raceDayRaw;

    // Repair older active RaceDay sessions that only stored eventUrl/siteUrl before
    // the event title/date fields were added. This keeps the dashboard from showing
    // a blank event line after updating the RaceDay files.
    if (raceDay?.eventUrl && (!getStoredEventTitle(raceDay) || !getStoredEventDateLabel(raceDay))) {
      try {
        const foundEvent = await findEventByUrl(
          raceDay.siteUrl || getTrackLiveRcUrl(nextTrack || {}) || raceDay.eventUrl,
          raceDay.eventUrl,
        );
        if (foundEvent?.title || foundEvent?.dateLabel) {
          raceDay = await saveRaceDayEvent({
            sessionId: raceDay.id || raceDay.raceDayId,
            eventUrl: raceDay.eventUrl,
            siteUrl: raceDay.siteUrl || getTrackLiveRcUrl(nextTrack || {}),
            eventTitle: foundEvent.title || getStoredEventTitle(raceDay),
            eventDateLabel: foundEvent.dateLabel || getStoredEventDateLabel(raceDay),
          });
        }
      } catch (error) {
        // Do not block RaceDay load if LiveRC cannot be reached.
        console.warn('[RaceDay] Could not repair stored LiveRC event title', error);
      }
    }

    if (generation !== loadGeneration.current) return null;
    setActive(raceDay);
    setTrack(nextTrack);
    setVehicles(nextVehicles);
    setCompareFields(nextFields);
    const raceDayId = raceDay?.id || raceDay?.raceDayId;
    if (raceDayId) {
      const storedPracticeDay = await getRaceDaySelectedPracticeDay(raceDayId);
      const [nextRuns, nextPracticeSummaries, nextLineups] = await Promise.all([
        getRaceDayRuns(raceDayId, raceDay.eventUrl || null),
        storedPracticeDay ? getPracticeSummariesForVehiclesByDay(raceDayId, nextVehicles, storedPracticeDay) : Promise.resolve({}),
        getRaceDayLineups(raceDay),
      ]);
      if (generation !== loadGeneration.current) return null;
      setRuns(nextRuns);
      setLineups(nextLineups);
      setSelectedPracticeDay(storedPracticeDay);
      setSelectedPracticeDayLabel(storedPracticeDay ? formatPracticeDayLabel(storedPracticeDay) : '');
      setPracticeSummaries(nextPracticeSummaries);
    } else {
      setRuns([]);
      setLineups([]);
      setSelectedPracticeDay(null);
      setSelectedPracticeDayLabel('');
      setPracticeSummaries({});
    }
    if (showLoading) setLoading(false);
    return { raceDay, track: nextTrack, vehicles: nextVehicles };
  }, []);

  useFocusEffect(useCallback(() => {
    let cancelled = false;

    async function loadAndResync() {
      const snapshot = await load();
      const raceDay = snapshot?.raceDay;
      const nextTrack = snapshot?.track;
      const nextVehicles = snapshot?.vehicles || [];
      if (cancelled || !raceDay?.eventUrl || !nextVehicles.length || autoSyncRunningRef.current) return;

      autoSyncRunningRef.current = true;
      vehicleLinkDismissedRef.current = false;
      setAutoSyncProgress(nextVehicles.map((vehicle) => ({
        key: normalizeId(vehicle.id || vehicle.vehicleId) || getVehicleDisplayName(vehicle),
        vehicleId: vehicle.id || vehicle.vehicleId,
        vehicleName: getVehicleDisplayName(vehicle),
        phase: 'queued',
        status: 'pending',
      })));
      setAutoSyncing(true);
      let waitingForClassSelection = false;
      try {
        const result = await syncLiveRcRaceDay({
          raceDay,
          track: nextTrack,
          vehicles: nextVehicles,
          eventUrl: raceDay.eventUrl,
          siteUrl: raceDay.siteUrl || getTrackLiveRcUrl(nextTrack || {}),
          onProgress: (update) => {
            if (!cancelled) {
              setAutoSyncProgress((previous) => mergeSyncProgress(previous, update));
              if (!vehicleLinkDismissedRef.current && (update?.status === 'needs-driver-name' || update?.status === 'needs-selection')) {
                setVehicleLinkSessionItem((current) => {
                  const currentId = normalizeId(current?.vehicleId);
                  const updateId = normalizeId(update?.vehicleId);
                  if (currentId && updateId && currentId !== updateId) return current;
                  return { ...(current || {}), ...update };
                });
              }
            }
          },
        });
        waitingForClassSelection = Boolean(result?.needsUserInput?.length);
        if (!vehicleLinkDismissedRef.current && waitingForClassSelection && result?.needsUserInput?.[0]) {
          setVehicleLinkSessionItem((current) => {
            const nextItem = result.needsUserInput[0];
            const currentId = normalizeId(current?.vehicleId);
            const nextId = normalizeId(nextItem?.vehicleId);
            if (currentId && nextId && currentId !== nextId) return current;
            return { ...(current || {}), ...nextItem };
          });
        } else if (!waitingForClassSelection) {
          setVehicleLinkSessionItem(null);
        }
        if (!cancelled) await load({ showLoading: false });
        // Keep the completed checklist visible briefly so the final car and
        // lineup steps visibly reach Done instead of disappearing immediately.
        if (!waitingForClassSelection && !cancelled) await new Promise((resolve) => setTimeout(resolve, 450));
      } catch (error) {
        console.warn('[RaceDay] Automatic LiveRC refresh failed', error);
      } finally {
        autoSyncRunningRef.current = false;
        if (!waitingForClassSelection && !cancelled) setAutoSyncing(false);
      }
    }

    loadAndResync();
    const subscription = DeviceEventEmitter.addListener('raceDayCloudChanged', async () => {
      const { active: current } = await hydrateActiveRaceDay();
      if (cancelled) return;
      if (!current) {
        ++loadGeneration.current;
        cancelled = true;
        setAutoSyncing(false);
        router.replace('/');
      } else {
        await load({ showLoading: false });
      }
    });
    return () => {
      subscription.remove();
      cancelled = true;
      setAutoSyncing(false);
    };
  }, [load]));

  function openResults(vehicle, run) {
    const fallbackRun = latestRunsByVehicle.get(normalizeId(vehicle.id || vehicle.vehicleId));
    setSelectedVehicle(vehicle);
    setSelectedRun(run || fallbackRun);
    setResultsOpen(true);
  }

  function finishResultsDismissal() {
    const target = pendingResultPopupRef.current;
    if (!target) return;
    pendingResultPopupRef.current = '';
    if (resultDismissTimerRef.current) {
      clearTimeout(resultDismissTimerRef.current);
      resultDismissTimerRef.current = null;
    }
    if (target === 'top5') setTop5Open(true);
    if (target === 'raceResults') setRaceResultsOpen(true);
  }

  function openResultsChild(run, target) {
    setSelectedRun(run);
    pendingResultPopupRef.current = target;
    setResultsOpen(false);
    if (Platform.OS !== 'ios') {
      if (resultDismissTimerRef.current) clearTimeout(resultDismissTimerRef.current);
      resultDismissTimerRef.current = setTimeout(finishResultsDismissal, 260);
    }
  }

  function openTop5(run) {
    openResultsChild(run, 'top5');
  }

  function openRaceResults(run) {
    openResultsChild(run, 'raceResults');
  }

  function waitForSyncPopupDismissal() {
    if (!syncOpen) return Promise.resolve();
    setSyncOpen(false);
    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (syncDismissTimerRef.current) clearTimeout(syncDismissTimerRef.current);
        syncDismissTimerRef.current = null;
        syncDismissResolverRef.current = null;
        resolve();
      };
      syncDismissResolverRef.current = finish;
      syncDismissTimerRef.current = setTimeout(finish, Platform.OS === 'ios' ? 900 : 260);
    });
  }

  async function handleToggleCompareField(key) {
    const next = toggleCompareField(compareFields, key);
    setCompareFields(next);
    await saveCompareFields(next);
  }

  function openPracticeSessions(vehicle) {
    setSelectedPracticeVehicle(vehicle);
    setPracticeSessionsOpen(true);
  }

  function handleDashboardModeChange(nextMode) {
    if (nextMode === 'practice') {
      if (selectedPracticeDay) {
        setDashboardMode('practice');
        return;
      }
      setPracticeDayPickerOpen(true);
      return;
    }
    setDashboardMode('race');
  }

  async function loadPracticeForDay(day, { sync = false } = {}) {
    const raceDayId = active?.id || active?.raceDayId;
    const dayKey = getPracticeDayKey(day);
    if (!raceDayId || !dayKey) return;

    setPracticeRefreshing(true);
    try {
      if (sync) {
        await syncLiveRcPracticeDay({
          raceDay: active,
          track,
          vehicles,
          practiceDay: day,
        });
      }
      const nextSummaries = await getPracticeSummariesForVehiclesByDay(raceDayId, vehicles, day);
      setPracticeSummaries(nextSummaries);
    } catch (error) {
      Alert.alert('Practice Refresh', error?.message || 'Practice refresh failed.');
      const nextSummaries = await getPracticeSummariesForVehiclesByDay(raceDayId, vehicles, day);
      setPracticeSummaries(nextSummaries);
    } finally {
      setPracticeRefreshing(false);
    }
  }

  async function refreshPracticeSummaries() {
    if (!selectedPracticeDay) {
      setPracticeDayPickerOpen(true);
      return;
    }
    await loadPracticeForDay(selectedPracticeDay, { sync: true });
  }

  async function handlePracticeDaySelected(day) {
    const raceDayId = active?.id || active?.raceDayId;
    const dayKey = getPracticeDayKey(day);
    if (!raceDayId || !dayKey) return;

    const savedDay = await saveRaceDaySelectedPracticeDay(raceDayId, day);
    pendingPracticeDayRef.current = savedDay;
    setPracticeDayPickerOpen(false);
    if (Platform.OS !== 'ios') {
      if (practiceDismissTimerRef.current) clearTimeout(practiceDismissTimerRef.current);
      practiceDismissTimerRef.current = setTimeout(finishPracticeDayDismissal, 260);
    }
  }

  async function finishPracticeDayDismissal() {
    const savedDay = pendingPracticeDayRef.current;
    if (!savedDay) return;
    pendingPracticeDayRef.current = null;
    if (practiceDismissTimerRef.current) {
      clearTimeout(practiceDismissTimerRef.current);
      practiceDismissTimerRef.current = null;
    }
    setSelectedPracticeDay(savedDay);
    setSelectedPracticeDayLabel(formatPracticeDayLabel(savedDay));
    setDashboardMode('practice');
    await loadPracticeForDay(savedDay, { sync: true });
  }

  function openSetup(vehicle) {
    const trackId = active?.trackId || track?.id || track?.trackId;
    const vehicleId = vehicle?.id || vehicle?.vehicleId;
    if (!trackId || !vehicleId) return;
    router.push(`/setups/editor/${trackId}/${vehicleId}`);
  }

  function confirmEndRaceDay() {
    Alert.alert('End Race Day?', 'This clears the active RaceDay session keys and returns to Dashboard. Saved runs stay local.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'End Race Day',
        style: 'destructive',
        onPress: async () => {
          await endRaceDay(active?.id || active?.raceDayId);
          router.replace('/');
        },
      },
    ]);
  }

  async function handleSynced(result) {
    await load();
    if (result?.progress?.length) setSyncProgress(result.progress);
  }

  function handleSyncProgress(update) {
    setSyncStatusOpen(true);
    setSyncProgress((previous) => mergeSyncProgress(previous, update));
    if (!vehicleLinkDismissedRef.current && (update?.status === 'needs-driver-name' || update?.status === 'needs-selection')) {
      setVehicleLinkSessionItem((current) => {
        const currentId = normalizeId(current?.vehicleId);
        const updateId = normalizeId(update?.vehicleId);
        if (currentId && updateId && currentId !== updateId) return current;
        return { ...(current || {}), ...update };
      });
    }
  }

  async function runLiveRcSync({ eventUrl, siteUrl, eventTitle, eventDateLabel, saveEvent = false } = {}) {
    if (syncing) return;

    const nextEventUrl = eventUrl || active?.eventUrl;
    const nextSiteUrl = siteUrl || active?.siteUrl || getTrackLiveRcUrl(track || {});
    if (!nextEventUrl) {
      setSyncOpen(true);
      return;
    }

    await waitForSyncPopupDismissal();
    vehicleLinkDismissedRef.current = false;
    setSyncing(true);
    setSyncStatusOpen(true);
    setSyncProgress([]);
    setSyncSummary('');

    let waitingForClassSelection = false;
    try {
      let raceDayForSync = {
        ...active,
        eventUrl: nextEventUrl,
        siteUrl: nextSiteUrl,
        eventTitle: eventTitle || getStoredEventTitle(active),
        eventDateLabel: eventDateLabel || getStoredEventDateLabel(active),
      };

      if (saveEvent) {
        raceDayForSync = await saveRaceDayEvent({
          sessionId: active?.id || active?.raceDayId,
          eventUrl: nextEventUrl,
          siteUrl: nextSiteUrl,
          eventTitle: raceDayForSync.eventTitle,
          eventDateLabel: raceDayForSync.eventDateLabel,
        });
        if (!raceDayForSync) return;
        if (nextEventUrl !== active?.eventUrl) {
          setRuns([]);
          setLineups([]);
        }
        setActive(raceDayForSync);
      }

      const result = await syncLiveRcRaceDay({
        raceDay: raceDayForSync,
        track,
        vehicles,
        eventUrl: nextEventUrl,
        siteUrl: nextSiteUrl,
        onProgress: handleSyncProgress,
      });

      await load({ showLoading: false });
      if (result?.progress?.length) setSyncProgress(result.progress);
      waitingForClassSelection = Boolean(result?.needsUserInput?.length);
      if (!vehicleLinkDismissedRef.current && waitingForClassSelection && result?.needsUserInput?.[0]) {
        setVehicleLinkSessionItem((current) => {
          const nextItem = result.needsUserInput[0];
          const currentId = normalizeId(current?.vehicleId);
          const nextId = normalizeId(nextItem?.vehicleId);
          if (currentId && nextId && currentId !== nextId) return current;
          return { ...(current || {}), ...nextItem };
        });
      } else if (!waitingForClassSelection) {
        setVehicleLinkSessionItem(null);
      }
      setSyncSummary(waitingForClassSelection ? 'Enter a Driver Name or choose a class below to continue.' : 'Complete.');
    } catch (error) {
      setSyncSummary(error?.message || 'LiveRC sync failed.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleEventClassSelection(item, option) {
    const raceDayId = active?.id || active?.raceDayId;
    const eventUrl = active?.eventUrl;
    const vehicleId = item?.vehicleId;
    if (!raceDayId || !eventUrl || !vehicleId || !option?.className) return;

    vehicleLinkDismissedRef.current = false;
    await saveRaceDayEventVehicleLink(active, eventUrl, vehicleId, option);
    setAutoSyncProgress((previous) => mergeSyncProgress(previous, {
      ...item,
      phase: 'class',
      status: 'matched',
      className: option.className,
      classFound: true,
      message: `${option.driverName || item.driverName || 'Driver'} linked to ${option.className} for this event. Re-checking Race #.`,
    }));
    setSyncProgress((previous) => mergeSyncProgress(previous, {
      ...item,
      phase: 'class',
      status: 'matched',
      className: option.className,
      classFound: true,
      message: `${option.driverName || item.driverName || 'Driver'} linked to ${option.className} for this event. Re-checking Race #.`,
    }));
    setVehicleLinkSessionItem(null);
    setAutoSyncProgress([]);
    setSyncProgress([]);
    setAutoSyncing(false);
    setSyncStatusOpen(false);
    await new Promise((resolve) => setTimeout(resolve, 80));
    runLiveRcSync();
  }

  async function handleEventDriverName(item, driverName) {
    const raceDayId = active?.id || active?.raceDayId;
    const eventUrl = active?.eventUrl;
    const vehicleId = item?.vehicleId;
    const cleanName = String(driverName || '').replace(/\s+/g, ' ').trim();
    if (!raceDayId || !eventUrl || !vehicleId || !cleanName) return;

    vehicleLinkDismissedRef.current = false;
    await saveRaceDayEventVehicleDriverName(active, eventUrl, vehicleId, cleanName);
    const searchingItem = {
      ...item,
      phase: 'driver',
      status: 'searching-driver',
      driverName: cleanName,
      message: `Searching LiveRC for ${cleanName} and available classes.`,
    };
    setVehicleLinkSessionItem(searchingItem);
    setAutoSyncProgress((previous) => mergeSyncProgress(previous, searchingItem));
    setSyncProgress((previous) => mergeSyncProgress(previous, searchingItem));
    await new Promise((resolve) => setTimeout(resolve, 80));
    runLiveRcSync();
  }

  function handleSyncPress() {
    if (!hasLiveRcEvent) {
      setSyncOpen(true);
      return;
    }
    runLiveRcSync();
  }

  function handleSyncSelectedEvent(eventPayload) {
    runLiveRcSync({ ...eventPayload, saveEvent: true });
  }

  if (loading) {
    return (
      <View style={raceDayStyles.screen}>
        <View style={raceDayStyles.container}>
          <RaceDayHeader title="RaceDay" subtitle="Loading" onLeftPress={() => router.replace('/')} leftLabel="Home" />
          <View style={raceDayStyles.empty}><ActivityIndicator /></View>
        </View>
      </View>
    );
  }

  if (!active?.trackId) {
    return (
      <View style={raceDayStyles.screen}>
        <View style={raceDayStyles.container}>
          <RaceDayHeader title="RaceDay" subtitle="No active session" onLeftPress={() => router.replace('/')} leftLabel="Home" />
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <TouchableOpacity accessibilityRole="button" style={raceDayStyles.primaryButton} onPress={raceDayEntry.handleRaceDayPress}>
              <Text style={raceDayStyles.primaryButtonText}>Start Raceday</Text>
            </TouchableOpacity>
          </View>
        </View>
        <RaceDayEntryModals raceDay={raceDayEntry} router={router} onEnd={raceDayEntry.endRaceDaySessionById} />
      </View>
    );
  }

  return (
    <View style={raceDayStyles.screen}>
      <View style={raceDayStyles.container}>
        <RaceDayHeader
          title="RaceDay"
          subtitle={trackName}
          leftLabel="Home"
          onLeftPress={() => router.replace('/')}
          rightLabel="End"
          rightTone="danger"
          onRightPress={confirmEndRaceDay}
        />

        <ScrollView contentContainerStyle={raceDayStyles.scrollContent} showsVerticalScrollIndicator={false}>
          <RaceDayModeToggle mode={dashboardMode} onChange={handleDashboardModeChange} />

          {dashboardMode === 'practice' ? (
            <RaceDayPracticeTrackCard
              raceDay={active}
              trackName={trackName}
              vehicleCount={vehicles.length}
              practiceDayLabel={selectedPracticeDayLabel}
              onSelectPracticeDay={() => setPracticeDayPickerOpen(true)}
              onRefreshPractice={refreshPracticeSummaries}
              refreshing={practiceRefreshing}
            >
              <RaceDayLiveHeader liveState={liveRcState} embedded />
            </RaceDayPracticeTrackCard>
          ) : (
            <View style={raceDayStyles.trackCard}>
              <View style={raceDayStyles.trackCardTopAccent} />
              <View style={raceDayStyles.raceDayTrackCardLayout}>
                <View style={raceDayStyles.flex1}>
                  <Text style={raceDayStyles.trackCardEyebrow}>Track &amp; Live</Text>
                  <Text style={raceDayStyles.cardTitle}>{trackName}</Text>
                  <Text style={raceDayStyles.cardSub}>
                    {new Date(active.startedAt || Date.now()).toLocaleDateString()} • {vehicles.length} vehicle{vehicles.length === 1 ? '' : 's'}
                  </Text>
                  {hasLiveRcEvent && eventDateLabel ? (
                    <Text style={raceDayStyles.dashboardEventDate} numberOfLines={1}>{eventDateLabel}</Text>
                  ) : null}
                </View>

                <View style={raceDayStyles.raceDayTrackCardActions}>
                  <TouchableOpacity style={raceDayStyles.changeEventButton} onPress={() => setSyncOpen(true)} activeOpacity={0.82}>
                    <Text style={raceDayStyles.changeEventButtonText}>{hasLiveRcEvent ? 'Change Event' : 'Choose Event'}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[raceDayStyles.pill, { borderColor: raceDayColors.blue }, syncing && { opacity: 0.55 }]}
                    onPress={handleSyncPress}
                    disabled={syncing}
                    activeOpacity={0.82}
                  >
                    {syncing ? (
                      <ActivityIndicator size="small" />
                    ) : (
                      <Text style={[raceDayStyles.pillText, { color: raceDayColors.text }]}>{hasLiveRcEvent ? 'Re-Sync' : 'Sync'}</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
              <RaceDayLiveHeader liveState={liveRcState} embedded />
            </View>
          )}

          {vehicles.length ? (dashboardMode === 'race' ? vehicles.map((vehicle) => {
            const id = normalizeId(vehicle.id || vehicle.vehicleId);
            return (
              <RaceDayVehicleCard
                key={id}
                vehicle={vehicle}
                latestRun={latestRunsByVehicle.get(id)}
                runsForVehicle={runsByVehicle.get(id)}
                lineup={lineupsByVehicle.get(id) || null}
                compareFields={compareFields}
                onOpenResults={(run) => openResults(vehicle, run)}
                onOpenSetup={() => openSetup(vehicle)}
              />
            );
          }) : vehicles.map((vehicle) => {
            const id = normalizeId(vehicle.id || vehicle.vehicleId);
            return (
              <RaceDayPracticeCard
                key={id}
                vehicle={vehicle}
                summary={practiceSummaries[id]}
                onOpenSessions={() => openPracticeSessions(vehicle)}
                onOpenSetup={() => openSetup(vehicle)}
              />
            );
          })) : (
            <View style={raceDayStyles.empty}>
              <Text style={raceDayStyles.emptyText}>No vehicles selected yet. Add vehicles to continue Race Day.</Text>
            </View>
          )}
        </ScrollView>
      </View>

      <RaceDayBottomActions
        secondaryLabel="Notes"
        onSecondaryPress={() => setNotesOpen(true)}
        tertiaryLabel="Changes"
        onTertiaryPress={() => setChangesOpen(true)}
        primaryLabel="Add Vehicles"
        onPrimaryPress={() => router.push('/raceday/select-vehicles?add=1')}
      />

      <RaceDayPopup
        visible={resultsOpen}
        title="Race Results"
        subtitle={selectedVehicle ? `${getVehicleDisplayName(selectedVehicle)} • tap stats to choose dashboard blocks` : 'Tap stats to choose dashboard blocks'}
        onClose={() => setResultsOpen(false)}
        onDismiss={finishResultsDismissal}
      >
        <RaceDayResultCard
          run={selectedRun}
          compareFields={compareFields}
          onToggleCompareField={handleToggleCompareField}
          onOpenTop5={openTop5}
          onOpenRaceResults={openRaceResults}
        />
      </RaceDayPopup>

      <RaceDayTop5Popup visible={top5Open} run={selectedRun} onClose={() => setTop5Open(false)} />
      <RaceDayRaceResultsPopup visible={raceResultsOpen} run={selectedRun} onClose={() => setRaceResultsOpen(false)} />

      <RaceDayNotesPopup
        visible={notesOpen}
        raceDay={active}
        track={track}
        onClose={() => setNotesOpen(false)}
      />

      <RaceDayRecentChangesPopup
        visible={changesOpen}
        raceDay={active}
        vehicles={vehicles}
        onClose={() => setChangesOpen(false)}
      />

      <RaceDayPracticeSessionsPopup
        visible={practiceSessionsOpen}
        raceDay={active}
        vehicle={selectedPracticeVehicle}
        practiceDayKey={getPracticeDayKey(selectedPracticeDay)}
        practiceDayLabel={selectedPracticeDayLabel}
        onClose={() => setPracticeSessionsOpen(false)}
      />

      <RaceDayPracticeDayPickerPopup
        visible={practiceDayPickerOpen}
        raceDay={active}
        track={track}
        vehicles={vehicles}
        selectedDayKey={selectedPracticeDay}
        onSelectDay={handlePracticeDaySelected}
        onClose={() => setPracticeDayPickerOpen(false)}
        onDismiss={finishPracticeDayDismissal}
      />

      <RaceDaySyncPopup
        visible={syncOpen}
        raceDay={active}
        track={track}
        onClose={() => setSyncOpen(false)}
        onDismiss={() => syncDismissResolverRef.current?.()}
        onSyncSelected={handleSyncSelectedEvent}
      />

      <RaceDaySyncStatusPopup
        visible={syncStatusOpen && !vehicleLinkItem}
        syncing={syncing}
        progress={syncProgress}
        summary={syncSummary}
        onClose={() => setSyncStatusOpen(false)}
      />

      <RaceDayAutoSyncOverlay
        visible={autoSyncing}
        progress={autoSyncProgress}
        onEnd={confirmEndRaceDay}
      />

      <RaceDayVehicleLinkPopup
        key={`${vehicleLinkItem?.vehicleId || vehicleLinkItem?.vehicleName || 'vehicle'}`}
        item={vehicleLinkItem}
        onClose={() => {
          vehicleLinkDismissedRef.current = true;
          setVehicleLinkSessionItem(null);
          setAutoSyncProgress([]);
          setSyncProgress([]);
          setAutoSyncing(false);
          setSyncStatusOpen(false);
        }}
        onSelectClass={handleEventClassSelection}
        onSubmitDriverName={handleEventDriverName}
      />
    </View>
  );
}
