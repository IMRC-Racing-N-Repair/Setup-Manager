import { imrcTrackUrl } from '../../../src/utils/liveRcUrl';

const tracks = 'https://live.shopimrc.com/api/v1/tracks';
const trackIds = new Map();

async function read(url) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok)
    throw new Error('IMRC Live request failed (HTTP ' + response.status + ').');
  const body = await response.json();
  if (!body.data) throw new Error('IMRC Live returned an empty response.');
  return body.data;
}

async function pages(url, limit = Infinity) {
  const items = [];
  let offset = 0;
  while (items.length < limit) {
    const page = await read(url + '?limit=100&offset=' + offset);
    items.push(...page.items);
    if (page.nextOffset == null) break;
    if (Number(page.nextOffset) <= offset)
      throw new Error('Invalid IMRC Live page offset.');
    offset = Number(page.nextOffset);
  }
  return items.slice(0, limit);
}

async function endpoint(site) {
  const track = imrcTrackUrl(site);
  if (!track) throw new Error('Enter an IMRC Live track address.');
  const slug = track.split('/').pop();
  if (!trackIds.has(slug)) {
    for (const item of await pages(tracks)) trackIds.set(item.slug, item.id);
  }
  if (!trackIds.has(slug))
    throw new Error('Track not found on IMRC Live: ' + slug);
  return tracks + '/' + encodeURIComponent(trackIds.get(slug));
}

export async function events(site, limit) {
  const rows = await pages((await endpoint(site)) + '/events', limit);
  return rows.map((row) => ({
    id: row.id,
    title: row.name,
    dateLabel: row.date,
    eventUrl: imrcTrackUrl(site) + '?event=' + encodeURIComponent(row.id),
  }));
}

export async function eventDetail(url) {
  const id = new URL(url).searchParams.get('event');
  if (!id) throw new Error('Select an IMRC Live event first.');
  return read((await endpoint(url)) + '/events/' + encodeURIComponent(id));
}

export async function practiceDays(site, month, limit) {
  const rows = await pages((await endpoint(site)) + '/practice/days');
  return rows
    .filter((row) => !month || row.date.startsWith(month))
    .slice(0, limit)
    .map((row) => ({
      key: row.date,
      dateKey: row.date,
      label: row.title,
      dateLabel: row.date,
      sessionCount: row.sessionCount,
      siteUrl: imrcTrackUrl(site),
      practiceUrl: imrcTrackUrl(site) + '?d=' + row.date,
    }));
}

export async function practiceSessions(site, day) {
  return pages(
    (await endpoint(site)) + '/practice/days/' + encodeURIComponent(day),
  );
}

export function driverStats(driver) {
  const laps = (driver.lapTimes || [])
    .map((time, i) => ({ lapNumber: i + 1, lapTime: Number(time) }))
    .filter((lap) => Number.isFinite(lap.lapTime) && lap.lapTime > 0);
  const times = laps.map((lap) => lap.lapTime);
  const sorted = [...times].sort((a, b) => a - b);
  const avg = times.length
    ? times.reduce((a, b) => a + b, 0) / times.length
    : 0;
  const best = Number(driver.best) || sorted[0];
  const bestLap = laps.find((lap) => lap.lapTime === best);
  const deviation = avg
    ? Math.sqrt(
        times.reduce((sum, time) => sum + (time - avg) ** 2, 0) / times.length,
      )
    : 0;
  const stats = {
    laps,
    driver: driver.name,
    driverName: driver.name,
    position: driver.position,
    lapsTime: driver.time ? driver.laps + '/' + driver.time : '',
    avgLap: (Number(driver.average) || avg || 0).toFixed(3),
    fastestLap: best
      ? best.toFixed(3) + (bestLap ? ' (L' + bestLap.lapNumber + ')' : '')
      : '',
    stdDeviation: avg ? deviation.toFixed(3) : '',
    consistency: avg ? (100 * (1 - deviation / avg)).toFixed(3) : '',
  };
  if (!avg && !Number(driver.average)) stats.avgLap = '';
  for (const n of [5, 10, 15])
    if (times.length >= n)
      stats['top' + n + 'Avg'] = (
        sorted.slice(0, n).reduce((a, b) => a + b, 0) / n
      ).toFixed(3);
  for (const n of [2, 3]) {
    const sums = times
      .slice(n - 1)
      .flatMap((_, i) =>
        laps[i + n - 1].lapNumber - laps[i].lapNumber === n - 1
          ? [times.slice(i, i + n).reduce((a, b) => a + b, 0)]
          : [],
      );
    if (sums.length)
      stats['top' + n + 'Consecutive'] = Math.min(...sums).toFixed(3);
  }
  return stats;
}

export async function standings(run, limit = Infinity) {
  const event = await eventDetail(run.eventUrl);
  const race = event.races.find((row) => row.id === run.imrcRaceId);
  if (!race) throw new Error('This race is no longer in the IMRC Live event.');
  return race.drivers
    .map(driverStats)
    .sort((a, b) => a.position - b.position)
    .slice(0, limit)
    .map((row) => ({ ...row, stats: row, isMe: row.driver === run.driver }));
}

export class ImrcLiveFeed {
  constructor({ siteUrl, onState }) {
    this.site = siteUrl;
    this.onState = onState;
    this.generation = 0;
  }
  start() {
    if (this.running) return;
    this.running = true;
    const generation = ++this.generation;
    const poll = async () => {
      let delay = 5000;
      try {
        const data = await read((await endpoint(this.site)) + '/live');
        if (generation !== this.generation) return;
        const races = data.event?.races || data.races || [];
        const race = races.find((row) => row.status === 'live');
        const practice = data.mode === 'practice' ? data.practice : null;
        const active = !data.stale && (practice ? Boolean(practice.active && !practice.stale) : Boolean(race));
        this.onState({
          configured: true,
          connection: 'connected',
          active,
          mode: data.mode,
          eventId: data.event?.id,
          eventName: data.event?.name,
          raceNumber: active && !practice && race ? String(race.number) : '',
          className: practice ? 'Practice' : race?.className,
          roundType: race?.round,
          heat: race?.heat,
          raceStatus: active ? 'Racing' : 'Waiting',
          drivers: practice?.drivers || race?.drivers || [],
          totalRaces: races.length,
          updatedAt: data.receivedAt,
        });
        delay = Math.max(1000, Number(data.pollAfterSeconds || 5) * 1000);
      } catch {
        if (generation === this.generation)
          this.onState({
            configured: true,
            connection: 'offline',
            active: false,
            drivers: [],
          });
      }
      if (generation === this.generation) this.timer = setTimeout(poll, delay);
    };
    poll();
  }
  stop() {
    this.running = false;
    this.generation++;
    clearTimeout(this.timer);
  }
}
