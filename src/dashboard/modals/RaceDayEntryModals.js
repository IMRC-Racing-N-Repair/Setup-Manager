import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import ActiveRaceDayModal from './ActiveRaceDayModal';
import RaceDayArchiveModal from './RaceDayArchiveModal';
import RaceDayStartModal from './RaceDayStartModal';

export default function RaceDayEntryModals({ raceDay, router, onEnd }) {
  const pendingStartActionRef = useRef(null);
  const pendingActiveSessionRef = useRef(null);
  const pendingArchiveSessionRef = useRef(null);
  const startDismissTimerRef = useRef(null);
  const activeDismissTimerRef = useRef(null);
  const archiveDismissTimerRef = useRef(null);

  const finishStartModalDismissal = useCallback(async () => {
    const action = pendingStartActionRef.current;
    if (!action) return;
    pendingStartActionRef.current = null;
    if (startDismissTimerRef.current) {
      clearTimeout(startDismissTimerRef.current);
      startDismissTimerRef.current = null;
    }

    if (action === 'newEvent') await raceDay.startNewRaceDayFlow();
    if (action === 'pastEvents') await raceDay.openPastEventsPicker();
  }, [raceDay.openPastEventsPicker, raceDay.startNewRaceDayFlow]);

  const queueStartModalAction = useCallback((action) => {
    pendingStartActionRef.current = action;
    raceDay.modals.setShowStartModal(false);
    if (Platform.OS !== 'ios') {
      if (startDismissTimerRef.current) clearTimeout(startDismissTimerRef.current);
      startDismissTimerRef.current = setTimeout(finishStartModalDismissal, 260);
    }
  }, [finishStartModalDismissal, raceDay.modals]);

  const finishActiveModalDismissal = useCallback(async () => {
    const session = pendingActiveSessionRef.current;
    if (!session) return;
    pendingActiveSessionRef.current = null;
    if (activeDismissTimerRef.current) {
      clearTimeout(activeDismissTimerRef.current);
      activeDismissTimerRef.current = null;
    }
    if (await raceDay.setActivePointerFromSession(session)) router.replace('/raceday/dashboard');
  }, [raceDay.setActivePointerFromSession, router]);

  const queueActiveSession = useCallback((session) => {
    pendingActiveSessionRef.current = session;
    raceDay.modals.setShowActiveModal(false);
    if (Platform.OS !== 'ios') {
      if (activeDismissTimerRef.current) clearTimeout(activeDismissTimerRef.current);
      activeDismissTimerRef.current = setTimeout(finishActiveModalDismissal, 260);
    }
  }, [finishActiveModalDismissal, raceDay.modals]);

  const finishArchiveModalDismissal = useCallback(async () => {
    const session = pendingArchiveSessionRef.current;
    if (!session) return;
    pendingArchiveSessionRef.current = null;
    if (archiveDismissTimerRef.current) {
      clearTimeout(archiveDismissTimerRef.current);
      archiveDismissTimerRef.current = null;
    }
    await raceDay.recallPastRaceDaySession(session);
  }, [raceDay.recallPastRaceDaySession]);

  const queueArchiveSession = useCallback((session) => {
    pendingArchiveSessionRef.current = session;
    raceDay.modals.setShowPastEventsModal(false);
    if (Platform.OS !== 'ios') {
      if (archiveDismissTimerRef.current) clearTimeout(archiveDismissTimerRef.current);
      archiveDismissTimerRef.current = setTimeout(finishArchiveModalDismissal, 260);
    }
  }, [finishArchiveModalDismissal, raceDay.modals]);

  useEffect(() => () => {
    if (startDismissTimerRef.current) clearTimeout(startDismissTimerRef.current);
    if (activeDismissTimerRef.current) clearTimeout(activeDismissTimerRef.current);
    if (archiveDismissTimerRef.current) clearTimeout(archiveDismissTimerRef.current);
  }, []);

  return (
    <>
      <RaceDayStartModal
        visible={raceDay.modals.showStartModal}
        onClose={() => raceDay.modals.setShowStartModal(false)}
        onNewEvent={() => queueStartModalAction('newEvent')}
        onPastEvents={() => queueStartModalAction('pastEvents')}
        onDismiss={finishStartModalDismissal}
      />

      <ActiveRaceDayModal
        visible={raceDay.modals.showActiveModal}
        choices={raceDay.modals.activeChoices}
        onClose={() => raceDay.modals.setShowActiveModal(false)}
        onContinue={queueActiveSession}
        onDismiss={finishActiveModalDismissal}
        onEnd={onEnd}
      />
      <RaceDayArchiveModal
        visible={raceDay.modals.showPastEventsModal}
        trackChoices={raceDay.modals.pastTrackChoices}
        sessionChoices={raceDay.modals.pastSessionChoices}
        selectedTrackId={raceDay.modals.selectedPastTrackId}
        detail={raceDay.modals.archiveDetail}
        loading={raceDay.modals.archiveLoading}
        onClose={() => {
          raceDay.modals.setShowPastEventsModal(false);
          raceDay.modals.setArchiveDetail?.(null);
        }}
        onBack={() => raceDay.selectPastTrack('')}
        onSelectTrack={raceDay.selectPastTrack}
        onOpenSession={queueArchiveSession}
        onCloseDetail={() => raceDay.modals.setArchiveDetail?.(null)}
        onDismiss={finishArchiveModalDismissal}
      />
    </>
  );
}
