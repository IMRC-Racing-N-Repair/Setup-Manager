import { normalizeLiveRcEventUrl } from './liverc/liveRcUrls';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { raceDayRunsKey, normalizeId } from './raceDayModel';

async function getJson(key, fallback) {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.warn(`[RaceDayResultStorage] Failed to read ${key}`, error);
    return fallback;
  }
}

async function setJson(key, value) {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export async function getRaceDayRuns(raceDayId, eventUrl) {
  const runs = await getJson(raceDayRunsKey(raceDayId), []);
  if (!Array.isArray(runs)) return [];
  if (eventUrl === undefined) return runs;
  const selected = normalizeLiveRcEventUrl(eventUrl);
  return selected ? runs.filter(run => normalizeLiveRcEventUrl(run.eventUrl) === selected) : [];
}

export async function saveRaceDayRuns(raceDayId, runs = []) {
  const sorted = [...runs].sort((a, b) => String(b.syncedAt || b.createdAt || '').localeCompare(String(a.syncedAt || a.createdAt || '')));
  await setJson(raceDayRunsKey(raceDayId), sorted);
  return sorted;
}

export async function addRaceDayRun(raceDayId, run) {
  const runs = await getRaceDayRuns(raceDayId);
  const nextRun = {
    id: run.id || `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    ...run,
  };
  const next = [nextRun, ...runs];
  await saveRaceDayRuns(raceDayId, next);
  return nextRun;
}

export async function addRaceDayRuns(raceDayId, newRuns = []) {
  const existing = await getRaceDayRuns(raceDayId);
  const byKey = new Map();

  [...newRuns, ...existing].forEach((run) => {
    const type = /\bseeding\b/i.test(run.roundLabel || '') ? 'seeding' : run.resultType;
    const key = [run.vehicleId, run.eventUrl, run.roundLabel, run.raceUrl, type].map((x) => normalizeId(x)).join('|');
    if (!byKey.has(key)) {
      byKey.set(key, {
        id: run.id || `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        ...run,
      });
    }
  });

  const next = Array.from(byKey.values());
  await saveRaceDayRuns(raceDayId, next);
  return next;
}

export function getRunsForVehicleFromList(runs = [], vehicleId) {
  const id = normalizeId(vehicleId);
  return (Array.isArray(runs) ? runs : []).filter((run) => normalizeId(run.vehicleId) === id);
}

export async function getRunsForVehicle(raceDayId, vehicleId) {
  const runs = await getRaceDayRuns(raceDayId);
  return getRunsForVehicleFromList(runs, vehicleId);
}

export function getLatestRunForVehicle(runs = [], vehicleId) {
  return getRunsForVehicleFromList(runs, vehicleId)[0] || null;
}
