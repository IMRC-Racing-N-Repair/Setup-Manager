import RaceDayEntryModals from '../../src/dashboard/modals/RaceDayEntryModals';
import { useRaceDayHome } from '../../src/dashboard/logic/useRaceDayHome';
import { DeviceEventEmitter } from 'react-native';
import { imrcTrackUrl } from '../../src/utils/liveRcUrl';
import { getTimedLaps } from '../../features/raceday/components/RaceDayLapChart';
import { useGuidedTour } from '../../features/support/components/GuidedTour';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Alert, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import useViewport from '../../src/layout/useViewport';
import { DESKTOP_WEB_MIN_WIDTH } from '../../src/layout/desktopWorkspace';
import RaceDayDesktopSidebar from '../../features/raceday/components/RaceDayDesktopSidebar';
import { raceDayDesktopStyles as desktopStyles } from '../../features/raceday/styles/raceDayDesktopStyles';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { mergeSyncProgress } from '../../features/raceday/components/RaceDaySyncStatusPopup';
import RaceDayAutoSyncOverlay from '../../features/raceday/components/RaceDayAutoSyncOverlay';
import RaceDayVehicleLinkPopup from '../../features/raceday/components/RaceDayVehicleLinkPopup';
import NewLookBottomNav from '../../src/navigation/NewLookBottomNav';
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
import { getCompareValue, getCompareFields, saveCompareFields, toggleCompareField } from '../../features/raceday/lib/raceDayCompare';
import { getTrackDisplayName, getTrackLiveRcUrl, getVehicleDisplayName, normalizeId } from '../../features/raceday/lib/raceDayModel';
import { syncLiveRcRaceDay } from '../../features/raceday/lib/liverc/liveRcSyncRunner';
import { syncLiveRcPracticeDay } from '../../features/raceday/lib/liverc/liveRcPracticeSyncRunner';
import { findEventByUrl } from '../../features/raceday/lib/liverc/liveRcEventFinder';
import { getRaceDayLiveStatus, isRaceDayEventCurrentDay } from '../../features/raceday/lib/raceDayLiveStatus';
import { raceDayColors, raceDayStyles } from '../../features/raceday/styles/raceDayStyles';

const LIVE_FEED_ENABLED_KEY = '@raceDayLiveFeedEnabled_v1';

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
  const tour = useGuidedTour();
  const router = useRouter();
  const raceDayEntry = useRaceDayHome({ router });
  const loadGeneration = useRef(0);
  const insets = useSafeAreaInsets();
  const { width, height } = useViewport();
  const isTabletLandscape = width >= 700 && width > height;
  const isDesktopWeb = Platform.OS === 'web' && width >= DESKTOP_WEB_MIN_WIDTH;
  const mobileWeb = Platform.OS === 'web' && !isDesktopWeb;
  const useTabletGrid = isTabletLandscape && !isDesktopWeb;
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
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [livePreferenceLoaded, setLivePreferenceLoaded] = useState(false);
  const [autoSyncing, setAutoSyncing] = useState(false);
  const [autoSyncProgress, setAutoSyncProgress] = useState([]);
  const [vehicleLinkSessionItem, setVehicleLinkSessionItem] = useState(null);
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
  const autoSyncCancelRef = useRef(null);
  const endingRaceDayRef = useRef(false);

  useEffect(() => () => {
    if (resultDismissTimerRef.current) clearTimeout(resultDismissTimerRef.current);
    if (syncDismissTimerRef.current) clearTimeout(syncDismissTimerRef.current);
    if (practiceDismissTimerRef.current) clearTimeout(practiceDismissTimerRef.current);
    syncDismissResolverRef.current?.();
  }, []);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(LIVE_FEED_ENABLED_KEY)
      .then((value) => {
        if (mounted) setLiveEnabled(value !== '0');
      })
      .finally(() => {
        if (mounted) setLivePreferenceLoaded(true);
      });
    return () => { mounted = false; };
  }, []);

  const trackName = getTrackDisplayName(track || {});
  const hasLiveRcEvent = Boolean(active?.eventUrl);
  const selectedEventTitleLabel = getStoredEventTitle(active) || getEventIdLabel(active?.eventUrl) || 'No event selected';
  // Older RaceDay sessions may have an event URL without a separately saved
  // track URL. The live feed only needs the LiveRC origin, so the event URL is
  // a valid fallback and keeps those existing sessions connected.
  const liveRcSiteUrl = active?.siteUrl || getTrackLiveRcUrl(track || {}) || active?.eventUrl || '';
  const liveRcState = useLiveRcLiveFeed(liveRcSiteUrl, Boolean(active?.trackId) && liveEnabled && livePreferenceLoaded);
  const liveStatus = getRaceDayLiveStatus(active || {}, liveRcState);
  const selectedEventDateLabel = getStoredEventDateLabel(active);
  const liveIsActive = Boolean(liveEnabled && liveStatus.liveActive);
  const eventStatusText = !hasLiveRcEvent
    ? 'No event selected'
    : liveIsActive
      ? 'Selected event is live now'
      : liveStatus.eventMismatch
        ? 'Selected event does not match the live track event'
        : liveStatus.currentDay
          ? 'Selected event · Waiting for live race activity'
          : 'Selected event · Not live today';
  const liveBadgeLabel = !liveEnabled
    ? 'LIVE OFF'
    : liveIsActive
      ? 'LIVE'
      : !hasLiveRcEvent
        ? 'NO EVENT'
        : liveStatus.eventMismatch
          ? 'MISMATCH'
          : liveStatus.currentDay
            ? 'WAITING'
            : 'NOT LIVE';

  const toggleLiveFeed = useCallback(() => {
    setLiveEnabled((current) => {
      const next = !current;
      AsyncStorage.setItem(LIVE_FEED_ENABLED_KEY, next ? '1' : '0').catch(() => {});
      return next;
    });
  }, []);
  const vehicleLinkItem = useMemo(() => {
    return vehicleLinkSessionItem || autoSyncProgress.find(
      (item) => item.status === 'needs-driver-name' || item.status === 'needs-selection'
    ) || null;
  }, [autoSyncProgress, vehicleLinkSessionItem]);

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

  const timedRun = useMemo(() => Array.from(runsByVehicle.values()).flat().find(run =>
    getTimedLaps(run).length || ['fastestLap', 'avgLap', 'lapsTime'].some(field =>
      Number.parseFloat(getCompareValue(run, field)) > 0
    )
  ), [runsByVehicle]);
  useEffect(() => {
    tour.setRoundReady(Boolean(timedRun) && dashboardMode === 'race');
    return () => tour.setRoundReady(false);
  }, [timedRun, dashboardMode, tour.setRoundReady]);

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
    let loadedRuns = [];
    if (raceDayId) {
      const storedPracticeDay = await getRaceDaySelectedPracticeDay(raceDayId);
      const [nextRuns, nextPracticeSummaries, nextLineups] = await Promise.all([
        getRaceDayRuns(raceDayId, raceDay.eventUrl || null),
        storedPracticeDay ? getPracticeSummariesForVehiclesByDay(raceDayId, nextVehicles, storedPracticeDay) : Promise.resolve({}),
        getRaceDayLineups(raceDay),
      ]);
      loadedRuns = nextRuns;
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
    return { raceDay, track: nextTrack, vehicles: nextVehicles, runs: loadedRuns };
  }, []);

  const cancelAutoSync = useCallback(() => {
    if (autoSyncCancelRef.current) autoSyncCancelRef.current.cancelled = true;
    setVehicleLinkSessionItem(null);
    setAutoSyncProgress([]);
    setAutoSyncing(false);
  }, []);

  const handleAutoSyncProgress = useCallback((update) => {
    setAutoSyncProgress((previous) => mergeSyncProgress(previous, update));
    if (update?.status === 'needs-driver-name' || update?.status === 'needs-selection') {
      setVehicleLinkSessionItem((current) => {
        const currentId = normalizeId(current?.vehicleId);
        const updateId = normalizeId(update?.vehicleId);
        if (currentId && updateId && currentId !== updateId) return current;
        return { ...(current || {}), ...update };
      });
    }
  }, []);

  useFocusEffect(useCallback(() => {
    let cancelled = false;

    async function loadAndResync() {
      const snapshot = await load();
      const raceDay = snapshot?.raceDay;
      const nextTrack = snapshot?.track;
      const nextVehicles = snapshot?.vehicles || [];
      const savedRuns = snapshot?.runs || [];
      if (cancelled || !raceDay?.eventUrl || !isRaceDayEventCurrentDay(raceDay) || !nextVehicles.length || autoSyncRunningRef.current) return;

      const cancelToken = { cancelled: false };
      autoSyncCancelRef.current = cancelToken;
      autoSyncRunningRef.current = true;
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
          existingRuns: savedRuns,
          shouldCancel: () => cancelled || cancelToken.cancelled,
          onProgress: (update) => {
            if (!cancelled && !cancelToken.cancelled) handleAutoSyncProgress(update);
          },
        });
        waitingForClassSelection = Boolean(result?.needsUserInput?.length);
        if (!cancelToken.cancelled && waitingForClassSelection && result?.needsUserInput?.[0]) {
          setVehicleLinkSessionItem((current) => {
            const nextItem = result.needsUserInput[0];
            const currentId = normalizeId(current?.vehicleId);
            const nextId = normalizeId(nextItem?.vehicleId);
            if (currentId && nextId && currentId !== nextId) return current;
            return { ...(current || {}), ...nextItem };
          });
        } else if (!cancelToken.cancelled && !waitingForClassSelection) {
          setVehicleLinkSessionItem(null);
        }
        if (!cancelled && !cancelToken.cancelled) await load({ showLoading: false });
        // Keep the completed checklist visible briefly so the final car and
        // lineup steps visibly reach Done instead of disappearing immediately.
        if (!waitingForClassSelection && !cancelled && !cancelToken.cancelled) await new Promise((resolve) => setTimeout(resolve, 450));
      } catch (error) {
        if (error?.code !== 'RACEDAY_SYNC_CANCELLED') console.warn('[RaceDay] Automatic LiveRC refresh failed', error);
      } finally {
        if (autoSyncCancelRef.current === cancelToken) autoSyncCancelRef.current = null;
        autoSyncRunningRef.current = false;
        if (!waitingForClassSelection && !cancelled && !cancelToken.cancelled) setAutoSyncing(false);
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
      if (autoSyncCancelRef.current) autoSyncCancelRef.current.cancelled = true;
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
    router.push(`/setups/editor/${trackId}/${vehicleId}?returnTo=raceday`);
  }

  async function finishRaceDay() {
    if (endingRaceDayRef.current) return;
    endingRaceDayRef.current = true;
    try {
      cancelAutoSync();
      await endRaceDay(active?.id || active?.raceDayId);
      router.replace('/');
    } catch (error) {
      console.warn('[RaceDay] Could not end the session', error);
      const message = 'Could not end Race Day. Please try again.';
      if (Platform.OS === 'web') window.alert(message);
      else Alert.alert('End Race Day', message);
    } finally {
      endingRaceDayRef.current = false;
    }
  }

  function confirmEndRaceDay() {
    if (endingRaceDayRef.current) return;
    const title = 'End Race Day?';
    const message = 'This ends the active session and returns to Dashboard. Saved runs stay in RaceDay History.';
    if (Platform.OS === 'web') {
      if (window.confirm(`${title}\n\n${message}`)) void finishRaceDay();
      return;
    }
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'End Race Day', style: 'destructive', onPress: finishRaceDay },
    ]);
  }

  async function runLiveRcSync({ eventUrl, siteUrl, eventTitle, eventDateLabel, saveEvent = false } = {}) {
    if (syncing || autoSyncRunningRef.current) return;

    const nextEventUrl = eventUrl || active?.eventUrl;
    const nextSiteUrl = siteUrl || active?.siteUrl || getTrackLiveRcUrl(track || {});
    if (!nextEventUrl) {
      setSyncOpen(true);
      return;
    }

    await waitForSyncPopupDismissal();
    const cancelToken = { cancelled: false };
    autoSyncCancelRef.current = cancelToken;
    autoSyncRunningRef.current = true;
    setSyncing(true);
    setAutoSyncProgress(vehicles.map((vehicle) => ({
      key: normalizeId(vehicle.id || vehicle.vehicleId) || getVehicleDisplayName(vehicle),
      vehicleId: vehicle.id || vehicle.vehicleId,
      vehicleName: getVehicleDisplayName(vehicle),
      phase: 'queued',
      status: 'pending',
    })));
    setAutoSyncing(true);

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
        existingRuns: nextEventUrl === active?.eventUrl ? runs : [],
        shouldCancel: () => cancelToken.cancelled,
        onProgress: (update) => {
          if (!cancelToken.cancelled) handleAutoSyncProgress(update);
        },
      });

      waitingForClassSelection = Boolean(result?.needsUserInput?.length);
      if (!cancelToken.cancelled && waitingForClassSelection && result?.needsUserInput?.[0]) {
        setVehicleLinkSessionItem((current) => {
          const nextItem = result.needsUserInput[0];
          const currentId = normalizeId(current?.vehicleId);
          const nextId = normalizeId(nextItem?.vehicleId);
          if (currentId && nextId && currentId !== nextId) return current;
          return { ...(current || {}), ...nextItem };
        });
      } else if (!cancelToken.cancelled && !waitingForClassSelection) {
        setVehicleLinkSessionItem(null);
      }

      if (!cancelToken.cancelled) await load({ showLoading: false });
      if (!waitingForClassSelection && !cancelToken.cancelled) tour.milestone('race-sync', 'after-sync');
      if (!waitingForClassSelection && !cancelToken.cancelled) await new Promise((resolve) => setTimeout(resolve, 450));
    } catch (error) {
      if (error?.code !== 'RACEDAY_SYNC_CANCELLED') {
        Alert.alert('RaceDay Refresh', error?.message || 'LiveRC refresh failed.');
      }
    } finally {
      if (autoSyncCancelRef.current === cancelToken) autoSyncCancelRef.current = null;
      autoSyncRunningRef.current = false;
      if (!waitingForClassSelection && !cancelToken.cancelled) setAutoSyncing(false);
      setSyncing(false);
    }
  }

  async function handleEventClassSelection(item, option) {
    const raceDayId = active?.id || active?.raceDayId;
    const eventUrl = active?.eventUrl;
    const vehicleId = item?.vehicleId;
    if (!raceDayId || !eventUrl || !vehicleId || !option?.className) return;

    await saveRaceDayEventVehicleLink(active, eventUrl, vehicleId, option);
    setAutoSyncProgress((previous) => mergeSyncProgress(previous, {
      ...item,
      phase: 'class',
      status: 'matched',
      className: option.className,
      classFound: true,
      message: `${option.driverName || item.driverName || 'Driver'} linked to ${option.className} for this event. Re-checking Race #.`,
    }));
    setVehicleLinkSessionItem(null);
    setAutoSyncProgress([]);
    setAutoSyncing(false);
    await new Promise((resolve) => setTimeout(resolve, 80));
    runLiveRcSync();
  }

  async function handleEventDriverName(item, driverName) {
    const raceDayId = active?.id || active?.raceDayId;
    const eventUrl = active?.eventUrl;
    const vehicleId = item?.vehicleId;
    const cleanName = String(driverName || '').replace(/\s+/g, ' ').trim();
    if (!raceDayId || !eventUrl || !vehicleId || !cleanName) return;

    await saveRaceDayEventVehicleDriverName(active, eventUrl, vehicleId, cleanName);
    const searchingItem = {
      ...item,
      phase: 'driver',
      status: 'searching-driver',
      driverName: cleanName,
      message: `Searching the event for ${cleanName} and available classes.`,
    };
    setVehicleLinkSessionItem(searchingItem);
    setAutoSyncProgress((previous) => mergeSyncProgress(previous, searchingItem));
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

  const handleBack = useCallback(() => {
    if (typeof router.canGoBack === 'function' && router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/');
  }, [router]);

  if (loading) {
    return (
      <View style={raceDayStyles.screen}>
        <View style={[raceDayStyles.container, isTabletLandscape && raceDayStyles.containerTabletLandscape, isDesktopWeb && desktopStyles.container, { paddingTop: insets.top }]}>
          <RaceDayHeader title="RaceDay" subtitle="Loading" onLeftPress={handleBack} leftLabel="‹ BACK" topOffset={false} />
          <View style={[raceDayStyles.empty, raceDayStyles.loadingShell]}>
            <ActivityIndicator color={raceDayColors.accent} />
            <Text style={raceDayStyles.loadingShellText}>Checking RaceDay, vehicles, and saved race information…</Text>
          </View>
        </View>
        <NewLookBottomNav active="raceday" router={router} bottomOffset={insets.bottom} inFlow={mobileWeb} />
      </View>
    );
  }

  if (!active?.trackId) {
    return (
      <View style={raceDayStyles.screen}>
        <View style={[raceDayStyles.container, isTabletLandscape && raceDayStyles.containerTabletLandscape, isDesktopWeb && desktopStyles.container, { paddingTop: insets.top }]}>
          <RaceDayHeader title="RaceDay" subtitle="No active session" onLeftPress={handleBack} leftLabel="‹ BACK" topOffset={false} />
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <TouchableOpacity accessibilityRole="button" style={raceDayStyles.primaryButton} onPress={raceDayEntry.handleRaceDayPress}>
              <Text style={raceDayStyles.primaryButtonText}>Start Raceday</Text>
            </TouchableOpacity>
          </View>
        </View>
        <RaceDayEntryModals raceDay={raceDayEntry} router={router} onEnd={raceDayEntry.endRaceDaySessionById} />
        <NewLookBottomNav active="raceday" router={router} bottomOffset={insets.bottom} inFlow={mobileWeb} />
      </View>
    );
  }

  const eventPanel = dashboardMode === 'practice' ? (
    <RaceDayPracticeTrackCard
      desktop={isDesktopWeb}
      raceDay={active}
      trackName={trackName}
      vehicleCount={vehicles.length}
      practiceDayLabel={selectedPracticeDayLabel}
      onSelectPracticeDay={() => setPracticeDayPickerOpen(true)}
      onRefreshPractice={refreshPracticeSummaries}
      refreshing={practiceRefreshing}
      liveEnabled={liveEnabled}
      liveMatched={liveIsActive}
      onToggleLive={toggleLiveFeed}
    >
      {liveIsActive && !isDesktopWeb ? <RaceDayLiveHeader liveState={liveRcState} embedded /> : null}
    </RaceDayPracticeTrackCard>
  ) : (
    <View style={[raceDayStyles.trackCard, isDesktopWeb && desktopStyles.event]}>
      <View collapsable={false} ref={tour.refFor('race-page')} style={raceDayStyles.trackCardHeader}>
        <View style={raceDayStyles.flex1}>
          {!isDesktopWeb && <Text style={raceDayStyles.trackCardEyebrow}>Live RaceDay</Text>}
          <Text style={[raceDayStyles.cardTitle, isDesktopWeb && desktopStyles.eventTitle]}>{trackName}</Text>
          {!isDesktopWeb && <Text style={raceDayStyles.trackEventStatusText} numberOfLines={1}>{eventStatusText}</Text>}
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={liveEnabled ? 'Turn live feed off' : 'Turn live feed on'}
          style={[raceDayStyles.trackLiveBadge, (!liveEnabled || !liveIsActive) && raceDayStyles.trackLiveBadgeInactive, isDesktopWeb && desktopStyles.liveButton]}
          onPress={toggleLiveFeed}
          activeOpacity={0.76}
        >
          <View style={[raceDayStyles.trackLiveDot, (!liveEnabled || !liveIsActive) && raceDayStyles.trackLiveDotInactive]} />
          <Text style={[raceDayStyles.trackLiveBadgeText, (!liveEnabled || !liveIsActive) && raceDayStyles.trackLiveBadgeTextInactive, isDesktopWeb && liveIsActive && desktopStyles.liveLabel]}>
            {liveBadgeLabel}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={[raceDayStyles.trackNavigationRow, isDesktopWeb && desktopStyles.navigation]}>
        <TouchableOpacity style={raceDayStyles.trackNavigationButton} onPress={() => setSyncOpen(true)} activeOpacity={0.82}>
          <View style={raceDayStyles.trackEventIdentity}>
            <Text style={[raceDayStyles.trackNavigationLabel, isDesktopWeb && desktopStyles.navigationLabel]}>{hasLiveRcEvent ? 'SELECTED EVENT' : 'RACEDAY EVENT'}</Text>
            <Text style={[raceDayStyles.trackNavigationText, isDesktopWeb && desktopStyles.navigationText]} numberOfLines={1}>
              {hasLiveRcEvent ? selectedEventTitleLabel : 'Choose race event'}
            </Text>
            <Text style={[raceDayStyles.trackNavigationMeta, isDesktopWeb && desktopStyles.navigationMeta]} numberOfLines={1}>
              {hasLiveRcEvent ? selectedEventDateLabel || 'Date not listed' : 'No event is currently selected'}
            </Text>
          </View>
          <View style={raceDayStyles.trackEventChangeAction}>
            <Text style={[raceDayStyles.trackEventChangeText, isDesktopWeb && desktopStyles.navigationAction]}>{hasLiveRcEvent ? 'CHANGE' : 'SELECT'}</Text>
            <Text style={raceDayStyles.trackNavigationArrow}>›</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[raceDayStyles.trackSyncButton, isDesktopWeb && desktopStyles.sync, syncing && { opacity: 0.55 }]}
          ref={tour.refFor('race-sync')} onPress={handleSyncPress}
          disabled={syncing}
          activeOpacity={0.82}
        >
          {syncing ? <ActivityIndicator size="small" /> : (
            <>
              <Text style={[raceDayStyles.trackNavigationLabel, isDesktopWeb && desktopStyles.navigationLabel]}>{imrcTrackUrl(liveRcSiteUrl) ? 'IMRC LIVE' : 'LIVERC'}</Text>
              <Text style={[raceDayStyles.trackSyncText, isDesktopWeb && desktopStyles.navigationAction]}>{hasLiveRcEvent ? 'RE-SYNC' : 'SYNC'}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
      {liveIsActive && !isDesktopWeb ? <RaceDayLiveHeader liveState={liveRcState} embedded /> : null}
    </View>
  );
  const vehicleResults = vehicles.length ? (
    <View style={useTabletGrid ? raceDayStyles.vehicleGridTabletLandscape : null}>
      {dashboardMode === 'race' ? vehicles.map((vehicle) => {
        const id = normalizeId(vehicle.id || vehicle.vehicleId);
        return (
          <View key={id} style={useTabletGrid ? raceDayStyles.vehicleGridCellTabletLandscape : null}>
            <RaceDayVehicleCard
              tutorialRun={timedRun}
              vehicle={vehicle}
              desktop={isDesktopWeb}
              latestRun={latestRunsByVehicle.get(id)}
              runsForVehicle={runsByVehicle.get(id)}
              lineup={lineupsByVehicle.get(id) || null}
              compareFields={compareFields}
              onOpenResults={(run) => openResults(vehicle, run)}
              onOpenSetup={() => openSetup(vehicle)}
            />
          </View>
        );
      }) : vehicles.map((vehicle) => {
        const id = normalizeId(vehicle.id || vehicle.vehicleId);
        return (
          <View key={id} style={useTabletGrid ? raceDayStyles.vehicleGridCellTabletLandscape : null}>
            <RaceDayPracticeCard
              vehicle={vehicle}
              desktop={isDesktopWeb}
              summary={practiceSummaries[id]}
              onOpenSessions={() => openPracticeSessions(vehicle)}
              onOpenSetup={() => openSetup(vehicle)}
            />
          </View>
        );
      })}
    </View>
  ) : (
    <View style={raceDayStyles.empty}>
      <Text style={raceDayStyles.emptyText}>No vehicles selected yet. Add vehicles to continue Race Day.</Text>
    </View>
  );

  return (
    <View style={raceDayStyles.screen}>
      <View style={[raceDayStyles.container, isTabletLandscape && raceDayStyles.containerTabletLandscape, isDesktopWeb && desktopStyles.container, { paddingTop: insets.top }]}>
        <RaceDayHeader
          title="RaceDay"
          subtitle={isDesktopWeb ? undefined : trackName}
          leftLabel="‹ BACK"
          onLeftPress={handleBack}
          rightLabel="END"
          rightTone="danger"
          onRightPress={confirmEndRaceDay}
          topOffset={false}
        />

        <ScrollView contentContainerStyle={[raceDayStyles.scrollContent, isTabletLandscape && raceDayStyles.scrollContentTabletLandscape, isDesktopWeb ? desktopStyles.scroll : { paddingBottom: mobileWeb ? 8 : 142 + insets.bottom }]} showsVerticalScrollIndicator={false}>
          <RaceDayModeToggle desktop={isDesktopWeb} mode={dashboardMode} onChange={handleDashboardModeChange} />

          {isDesktopWeb ? (
            <View style={desktopStyles.columns}>
              <View style={desktopStyles.main}>
                {eventPanel}
                <Text accessibilityRole="header" style={desktopStyles.resultsHeading}>
                  {dashboardMode === 'race' ? 'Vehicle results' : 'Practice results'}
                </Text>
                {vehicleResults}
              </View>
              <RaceDayDesktopSidebar
                raceDayId={active.id || active.raceDayId}
                vehicles={vehicles}
                lineups={lineups}
                liveState={liveRcState}
                liveIsActive={liveIsActive}
                eventStatus={liveEnabled ? eventStatusText : 'Live feed is off'}
                notesOpen={notesOpen}
                changesOpen={changesOpen}
                onOpenNotes={() => setNotesOpen(true)}
                onOpenChanges={() => setChangesOpen(true)}
              />
            </View>
          ) : (
            <>
              {eventPanel}
              {mobileWeb && (
                <Text accessibilityRole="header" style={raceDayStyles.webResultsHeading}>
                  {dashboardMode === 'race' ? 'Vehicle results' : 'Practice results'}
                </Text>
              )}
              {vehicleResults}
            </>
          )}
        </ScrollView>
      </View>

      <RaceDayBottomActions
        docked
        desktop={isDesktopWeb}
        tabletLandscape={isTabletLandscape}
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
        subtitle={isDesktopWeb
          ? (selectedVehicle ? getVehicleDisplayName(selectedVehicle) : undefined)
          : (selectedVehicle ? `${getVehicleDisplayName(selectedVehicle)} • tap stats to choose dashboard blocks` : 'Tap stats to choose dashboard blocks')}
        onClose={() => setResultsOpen(false)}
        onDismiss={finishResultsDismissal}
        centered={Platform.OS === 'web'}
        desktop={isDesktopWeb}
      >
        <RaceDayResultCard
          visible={resultsOpen}
          run={selectedRun}
          desktop={isDesktopWeb}
          compareFields={compareFields}
          onToggleCompareField={handleToggleCompareField}
          onOpenTop5={openTop5}
          onOpenRaceResults={openRaceResults}
        />
      </RaceDayPopup>

      <RaceDayTop5Popup desktop={isDesktopWeb} visible={top5Open} run={selectedRun} onClose={() => setTop5Open(false)} />
      <RaceDayRaceResultsPopup desktop={isDesktopWeb} visible={raceResultsOpen} run={selectedRun} onClose={() => setRaceResultsOpen(false)} />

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
        desktop={isDesktopWeb}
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

      <RaceDayAutoSyncOverlay
        visible={autoSyncing}
        progress={autoSyncProgress}
        onEnd={confirmEndRaceDay}
        onCancel={cancelAutoSync}
      />

      <RaceDayVehicleLinkPopup
        key={`${vehicleLinkItem?.vehicleId || vehicleLinkItem?.vehicleName || 'vehicle'}`}
        item={vehicleLinkItem}
        onClose={cancelAutoSync}
        onSelectClass={handleEventClassSelection}
        onSubmitDriverName={handleEventDriverName}
      />
      <NewLookBottomNav active="raceday" router={router} bottomOffset={insets.bottom} inFlow={mobileWeb} />
    </View>
  );
}
