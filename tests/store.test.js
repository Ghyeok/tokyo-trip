import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DATES, initialDate, sortItems, totals, parseAmount, parseRate, purgeCoords,
  parseItems, makeBackup, mapsUrl,
} from '../store.js';

const DAY = 24 * 60 * 60 * 1000;
const item = (over = {}) => ({
  id: 'a', date: '2027-01-05', time: '', title: '센소지', amount: 0, currency: 'JPY', memo: '', place: null, ...over,
});

test('여행 날짜는 1월 5일부터 8일까지다', () => {
  assert.deepEqual(DATES, ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']);
});

test('여행 중에는 오늘, 그 외에는 첫날이 열린다', () => {
  assert.equal(initialDate(new Date(2027, 0, 7, 0, 30)), '2027-01-07');
  assert.equal(initialDate(new Date(2027, 0, 2)), '2027-01-05');
  assert.equal(initialDate(new Date(2027, 0, 9)), '2027-01-05');
});

test('시간순으로 정렬하고 시간 미정은 입력순으로 뒤에 둔다', () => {
  const items = [
    item({ id: '1' }), item({ id: '2', time: '12:00' }),
    item({ id: '3' }), item({ id: '4', time: '09:30' }),
  ];
  assert.deepEqual(sortItems(items).map((i) => i.id), ['4', '2', '1', '3']);
  assert.equal(items[0].id, '1');
});

test('엔과 원을 따로 더하고 원화로 합산한다', () => {
  const items = [
    item({ amount: 1200 }), item({ amount: 5405 }), item({ amount: 15000, currency: 'KRW' }),
  ];
  assert.deepEqual(totals(items, 950), { jpy: 6605, krw: 15000, combined: 77748 });
  assert.deepEqual(totals([], 950), { jpy: 0, krw: 0, combined: 0 });
});

test('환율은 0보다 큰 숫자만 받는다', () => {
  assert.equal(parseRate('950'), 950);
  assert.equal(parseRate(' 1,012.35 '), 1012.35);
  for (const bad of ['', '0', '-1', 'abc', '1.2.3']) assert.equal(parseRate(bad), null, bad);
});

test('금액 입력을 정수로 바꾼다', () => {
  assert.equal(parseAmount(''), 0);
  assert.equal(parseAmount('1,200'), 1200);
  assert.equal(parseAmount('１２００'), 1200);
  assert.equal(parseAmount(' ¥1200 '), 1200);
  assert.equal(parseAmount('₩15,000'), 15000);
  for (const bad of ['-5', '12.5', 'abc', '99999999999999999999']) {
    assert.equal(parseAmount(bad), null, bad);
  }
});

test('30일이 지난 좌표만 지우고 장소 ID는 남긴다', () => {
  const now = 100 * DAY;
  const place = (savedAt) => ({ placeId: 'p', lat: 35, lng: 139, savedAt });
  const [old, recent, none] = purgeCoords(
    [item({ place: place(now - 30 * DAY - 1) }), item({ place: place(now - 29 * DAY) }), item()], now,
  );
  assert.deepEqual(old.place, { placeId: 'p', lat: null, lng: null, savedAt: now - 30 * DAY - 1 });
  assert.equal(recent.place.lat, 35);
  assert.equal(none.place, null);
});

test('백업을 내보냈다가 그대로 가져온다', () => {
  const items = [item({ amount: 300, place: { placeId: 'p', lat: 35, lng: 139, savedAt: 1 } })];
  assert.deepEqual(parseItems(makeBackup(items)), items);
});

test('잘못된 백업은 거부한다', () => {
  const bad = [
    '', '{}', '[]', 'null', '{"items":{}}',
    makeBackup([item({ date: '2027-01-09' })]),
    makeBackup([item({ title: ' ' })]),
    makeBackup([item({ amount: -1 })]),
    makeBackup([item({ amount: '100' })]),
    makeBackup([item({ currency: 'USD' })]),
    makeBackup([item({ time: '25:00' })]),
    makeBackup([item({ id: 1 })]),
    makeBackup([item(), item()]),
    makeBackup([item({ place: { placeId: '' } })]),
    makeBackup([item({ place: { placeId: 'p', lat: 'x', lng: 1, savedAt: 1 } })]),
  ];
  for (const text of bad) assert.throws(() => parseItems(text), undefined, text);
});

test('구글 지도 링크는 좌표를, 없으면 이름을 쓴다', () => {
  const place = { placeId: 'p1', lat: 35.5, lng: 139.5, savedAt: 1 };
  const query = (i) => Object.fromEntries(new URL(mapsUrl(i)).searchParams);
  assert.deepEqual(query(item({ place })), { api: '1', query: '35.5,139.5', query_place_id: 'p1' });
  assert.equal(query(item({ title: 'A&B', place: { ...place, lat: null, lng: null } })).query, 'A&B');
});
