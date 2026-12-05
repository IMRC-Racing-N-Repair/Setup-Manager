import { driverStats, eventDetail, practiceSessions } from './imrcLiveApi';
import { getRaceDayEventVehicleLink } from './raceDayEventVehicleLinkStorage';
import { getVehicleDisplayName, getVehicleTransponder } from './raceDayModel';
import { addRaceDayRuns } from './raceDayResultStorage';
import { getRaceDayLineups, saveRaceDayLineups } from './raceDayLineupStorage';
import { appendRaceDayPracticeSessions } from './raceDayPracticeStorage';

const norm = (value) =>
  String(value || '')
    .trim()
    .toLowerCase();

export async function syncImrcEvent({
  raceDay,
  vehicles,
  eventUrl,
  onProgress,
  shouldCancel,
}) {
  const event = await eventDetail(eventUrl);
  const results = [],
    runs = [],
    lineups = [];
  const entries = event.races.flatMap((race) =>
    (race.drivers || []).map((driver) => ({ race, driver })),
  );
  function checkCancel() {
    if (shouldCancel?.())
      throw Object.assign(new Error('Sync cancelled'), {
        code: 'RACEDAY_SYNC_CANCELLED',
      });
  }
  for (const vehicle of vehicles) {
    checkCancel();
    const vehicleId = vehicle.id || vehicle.vehicleId;
    const common = {
      vehicleId,
      eventUrl,
      transponder: getVehicleTransponder(vehicle),
      vehicleName: getVehicleDisplayName(vehicle),
    };
    const link = await getRaceDayEventVehicleLink(raceDay, eventUrl, vehicleId);
    const names = [
      link?.driverName,
      link?.fullName,
      vehicle.driverName,
      vehicle.fullName,
      vehicle.ownerName,
      vehicle.nickname,
      vehicle.driverNickname,
    ]
      .map(norm)
      .filter(Boolean);
    const tx = getVehicleTransponder(vehicle);
    let selected = entries.filter(
      ({ driver }) => tx && String(driver.transponderId || '') === tx,
    );
    if (!selected.length) {
      selected = entries.filter(({ driver }) =>
        names.includes(norm(driver.name)),
      );
      const classOptions = [
        ...new Map(
          selected.map(({ race, driver }) => [
            race.className,
            {
              className: race.className,
              driverName: driver.name,
              fullName: driver.name,
            },
          ]),
        ).values(),
      ];
      if (link?.className)
        selected = selected.filter(
          ({ race }) => race.className === link.className,
        );
      if (!selected.length || !link?.className) {
        const item = {
          ...common,
          ok: false,
          classOptions,
          needsDriverName: !selected.length,
          needsClassSelection: Boolean(selected.length),
          driverName: selected[0]?.driver.name,
          requestedDriverName: link?.driverName || vehicle.driverName || '',
          status: selected.length ? 'needs-selection' : 'needs-driver-name',
          message: selected.length
            ? 'Choose the class for this vehicle.'
            : 'Enter the driver name shown on IMRC Live.',
        };
        results.push(item);
        onProgress?.(item);
        continue;
      }
    }
    for (const { race, driver } of selected) {
      const number = String(race.round || '').match(/\d+/)?.[0] || '';
      const resultType = /^m|main|final/i.test(race.round)
        ? 'main'
        : /^s/i.test(race.round)
          ? 'seeding'
          : 'qualifier';
      const roundLabel =
        {
          main: 'Main',
          seeding: 'Seeding Round',
          qualifier: 'Qualifier Round',
        }[resultType] +
        ' ' +
        number;
      const meta = {
        ...common,
        source: 'imrc-live',
        raceDayId: raceDay.id,
        trackId: raceDay.trackId,
        eventUrl,
        imrcRaceId: race.id,
        className: race.className,
        raceNumber: String(race.number),
        roundLabel: roundLabel.trim(),
        resultType,
        raceUrl: eventUrl + '&race=' + encodeURIComponent(race.id),
        driver: driver.name,
      };
      if (race.status === 'completed') {
        const stats = driverStats(driver);
        runs.push({
          ...meta,
          ...stats,
          laps: driver.laps,
          stats,
          syncedAt: event.updatedAt,
        });
      } else lineups.push(meta);
    }
    results.push({ ...common, ok: true });
    onProgress?.({
      ...common,
      status: 'complete',
      message: 'IMRC Live results and lineups checked.',
    });
  }
  checkCancel();
  const previous = await getRaceDayLineups({ ...raceDay, eventUrl });
  const refreshed = new Set(
    vehicles.map((vehicle) => vehicle.id || vehicle.vehicleId),
  );
  checkCancel();
  await saveRaceDayLineups(raceDay.id, [
    ...previous.filter((row) => !refreshed.has(row.vehicleId)),
    ...lineups.map(row => ({ ...row, eventUrl })),
  ]);
  if (runs.length) await addRaceDayRuns(raceDay.id, runs);
  return {
    ok: results.some((item) => item.ok),
    results,
    runs,
    needsUserInput: results.filter((item) => !item.ok),
    needsClassSelection: results.filter((item) => item.needsClassSelection),
    needsDriverName: results.filter((item) => item.needsDriverName),
  };
}

export async function syncImrcPractice({
  raceDay,
  vehicles,
  practiceDay,
  siteUrl,
  onProgress,
}) {
  const day = practiceDay.key || practiceDay.dateKey;
  const sessions = await practiceSessions(siteUrl, day);
  const summary = {
    practiceDayKey: day,
    savedCount: 0,
    vehicleCount: vehicles.length,
    vehicles: [],
  };
  for (const vehicle of vehicles) {
    const vehicleId = vehicle.id || vehicle.vehicleId;
    const tx = getVehicleTransponder(vehicle);
    const matching = sessions
      .filter((row) => tx && String(row.transponderId) === tx)
      .map((row) => {
        const stats = driverStats(row);
        return {
          ...stats,
          id: row.id,
          startedAt: row.startedAt,
          endedAt: row.endedAt,
          fastLap: row.best,
          lapCount: row.laps,
          source: 'imrc-live',
          practiceDayKey: day,
          practiceDayLabel: practiceDay.label,
          transponder: tx,
        };
      });
    const saved = await appendRaceDayPracticeSessions(
      raceDay.id,
      vehicleId,
      matching,
    );
    summary.savedCount += saved.length;
    summary.vehicles.push({ vehicleId, tx, savedCount: saved.length });
    onProgress?.({
      vehicleId,
      tx,
      status: 'complete',
      savedCount: saved.length,
    });
  }
  return summary;
}
