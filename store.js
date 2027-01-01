// 화면과 무관한 데이터 규칙
export const DATES = ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'];

const COORD_TTL = 30 * 24 * 60 * 60 * 1000;

export function initialDate(now) {
  const pad = (n) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return DATES.includes(today) ? today : DATES[0];
}

export function sortItems(items) {
  // '~'는 숫자보다 뒤에 오므로 시간 미정이 맨 뒤로 간다
  const key = (item) => item.time || '~';
  return [...items].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

// rate는 100엔당 원
export function totals(items, rate) {
  const sum = (currency) => items
    .filter((item) => item.currency === currency)
    .reduce((acc, item) => acc + item.amount, 0);
  const jpy = sum('JPY');
  const krw = sum('KRW');
  return { jpy, krw, combined: Math.round(jpy * rate / 100) + krw };
}

export function parseAmount(text) {
  const digits = text.normalize('NFKC').replace(/[\s,¥₩]/g, '');
  if (digits === '') return 0;
  const amount = Number(digits);
  return /^\d+$/.test(digits) && Number.isSafeInteger(amount) ? amount : null;
}

export function parseRate(text) {
  const digits = text.normalize('NFKC').replace(/[\s,]/g, '');
  const rate = Number(digits);
  return /^\d+(\.\d+)?$/.test(digits) && rate > 0 ? rate : null;
}

// 구글 약관: 위도·경도는 최대 30일까지만 저장할 수 있다
export function purgeCoords(items, now) {
  return items.map((item) =>
    item.place && now - item.place.savedAt > COORD_TTL
      ? { ...item, place: { ...item.place, lat: null, lng: null } }
      : item);
}

export function makeBackup(items) {
  return JSON.stringify({ items }, null, 2);
}

export function parseItems(text) {
  const { items } = JSON.parse(text);
  if (!Array.isArray(items) || !items.every(isItem)) throw new Error('일정 형식이 아닙니다.');
  if (new Set(items.map((item) => item.id)).size !== items.length) throw new Error('중복된 일정이 있습니다.');
  return items.map(({ id, date, time, title, amount, currency, memo, place }) => ({
    id, date, time, title, amount, currency, memo,
    place: place && { placeId: place.placeId, lat: place.lat, lng: place.lng, savedAt: place.savedAt },
  }));
}

function isItem(item) {
  return typeof item?.id === 'string'
    && DATES.includes(item.date)
    && /^(([01]\d|2[0-3]):[0-5]\d)?$/.test(item.time)
    && typeof item.title === 'string' && item.title.trim() !== ''
    && Number.isSafeInteger(item.amount) && item.amount >= 0
    && (item.currency === 'JPY' || item.currency === 'KRW')
    && typeof item.memo === 'string'
    && (item.place === null || isPlace(item.place));
}

function isPlace(place) {
  const isCoord = (n) => n === null || Number.isFinite(n);
  return typeof place?.placeId === 'string' && place.placeId !== ''
    && isCoord(place.lat) && isCoord(place.lng) && Number.isFinite(place.savedAt);
}

export function mapsUrl({ title, place }) {
  const query = place.lat === null || place.lng === null ? title : `${place.lat},${place.lng}`;
  return `https://www.google.com/maps/search/?${new URLSearchParams({
    api: '1', query, query_place_id: place.placeId,
  })}`;
}
