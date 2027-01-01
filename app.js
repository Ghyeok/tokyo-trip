import {
  DATES, initialDate, sortItems, totals, parseAmount, parseRate, purgeCoords, parseItems, makeBackup, mapsUrl,
} from './store.js';
import { openMap } from './map.js';

const ITEMS_KEY = 'tokyo-trip-items';
const API_KEY = 'tokyo-trip-api-key';
const RATE_KEY = 'tokyo-trip-rate';
const DEFAULT_RATE = 820; // 100엔당 원, 2027-01-02 확인

const $ = (id) => document.getElementById(id);
const form = $('edit-form');
const fields = form.elements;
const money = (n, currency) => `${currency === 'JPY' ? '¥' : '₩'}${n.toLocaleString('ko-KR')}`;
const dayLabel = (date) => {
  const [year, month, day] = date.split('-').map(Number);
  return { day, month, weekday: '일월화수목금토'[new Date(year, month - 1, day).getDay()] };
};

let rate = parseRate(localStorage.getItem(RATE_KEY) ?? '') ?? DEFAULT_RATE;
let items = loadItems();
let selected = initialDate(new Date());
let editingId = null;
let place = null;

function loadItems() {
  const raw = localStorage.getItem(ITEMS_KEY);
  if (raw === null) return [];
  try {
    return purgeCoords(parseItems(raw), Date.now());
  } catch {
    localStorage.setItem(`${ITEMS_KEY}-damaged`, raw);
    alert('저장된 일정을 읽지 못했습니다. 원본은 이 기기에 따로 보관했습니다. 백업 파일이 있다면 설정에서 가져오세요.');
    return [];
  }
}

function saveItems(next) {
  try {
    localStorage.setItem(ITEMS_KEY, makeBackup(next));
  } catch {
    alert('저장하지 못했습니다. 기기의 저장 공간을 확인해 주세요.');
    return false;
  }
  items = next;
  render();
  return true;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function render() {
  document.body.dataset.day = DATES.indexOf(selected);
  $('tabs').replaceChildren(...DATES.map((date, index) => {
    const { day, weekday } = dayLabel(date);
    const tab = el('button', '', `${day} ${weekday}`);
    tab.type = 'button';
    tab.dataset.day = index;
    if (date === selected) tab.setAttribute('aria-current', 'date');
    tab.addEventListener('click', () => {
      selected = date;
      render();
      $('tabs').children[index].focus();
    });
    return tab;
  }));

  const dayItems = sortItems(items.filter((item) => item.date === selected));
  $('list').replaceChildren(...dayItems.map((item) => {
    const name = el('span', 'name', item.title);
    if (item.memo) name.append(el('small', '', item.memo));
    const button = document.createElement('button');
    button.type = 'button';
    button.append(
      el('span', 'time', item.time || '미정'),
      el('span', 'stop', ''),
      name,
      el('span', item.amount ? 'amount' : 'amount zero', money(item.amount, item.currency)),
    );
    button.addEventListener('click', () => openEditor(item));
    const li = document.createElement('li');
    li.append(button);
    return li;
  }));
  $('empty').hidden = dayItems.length > 0;

  const { month, day } = dayLabel(selected);
  $('day-label').textContent = `${month}월 ${day}일`;
  const trip = totals(items, rate);
  $('day-total').textContent = money(totals(dayItems, rate).combined, 'KRW');
  $('trip-total').textContent = money(trip.combined, 'KRW');
  $('trip-detail').textContent =
    `${money(trip.jpy, 'JPY')} + ${money(trip.krw, 'KRW')} (100엔 = ${rate.toLocaleString('ko-KR')}원)`;
}

function openEditor(item) {
  editingId = item?.id ?? null;
  $('edit-title').textContent = item ? '일정 수정' : '일정 추가';
  fields.title.value = item?.title ?? '';
  fields.date.value = item?.date ?? selected;
  fields.time.value = item?.time ?? '';
  fields.amount.value = item?.amount || '';
  fields.currency.value = item?.currency ?? 'JPY';
  fields.memo.value = item?.memo ?? '';
  fields.title.setCustomValidity('');
  fields.amount.setCustomValidity('');
  $('delete-button').hidden = !item;
  setPlace(item?.place ?? null);
  updateMapButton();
  $('edit-dialog').showModal();
}

function setPlace(next, query = '') {
  place = next;
  $('place-linked').hidden = !place;
  if (!place) return;
  if (!fields.title.value.trim()) fields.title.value = query;
  $('place-link').href = mapsUrl({ title: fields.title.value, place });
}

function updateMapButton() {
  let reason = '';
  if (!navigator.onLine) reason = '인터넷에 연결되면 지도에서 찾을 수 있어요.';
  else if (!localStorage.getItem(API_KEY)) reason = '설정에서 구글 지도 API 키를 넣으면 지도에서 찾을 수 있어요.';
  $('map-button').disabled = reason !== '';
  $('map-reason').textContent = reason;
}

fields.date.append(...DATES.map((date) => {
  const { month, day, weekday } = dayLabel(date);
  return new Option(`${month}월 ${day}일 (${weekday})`, date);
}));

for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
for (const input of [fields.title, fields.amount, $('rate-input')]) {
  input.addEventListener('input', () => input.setCustomValidity(''));
}
window.addEventListener('online', updateMapButton);
window.addEventListener('offline', updateMapButton);

$('add-button').addEventListener('click', () => openEditor(null));

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const title = fields.title.value.trim();
  const amount = parseAmount(fields.amount.value);
  if (!title) fields.title.setCustomValidity('이름을 입력해 주세요.');
  if (amount === null) fields.amount.setCustomValidity('0 이상의 숫자만 입력해 주세요.');
  if (!form.reportValidity()) return;

  const item = {
    id: editingId ?? crypto.randomUUID(),
    date: fields.date.value,
    time: fields.time.value,
    title,
    amount,
    currency: fields.currency.value,
    memo: fields.memo.value.trim(),
    place,
  };
  const next = editingId ? items.map((old) => (old.id === editingId ? item : old)) : [...items, item];
  const previous = selected;
  selected = item.date;
  if (saveItems(next)) $('edit-dialog').close();
  else selected = previous;
});

$('delete-button').addEventListener('click', () => {
  if (!confirm('이 일정을 삭제할까요?')) return;
  if (saveItems(items.filter((item) => item.id !== editingId))) $('edit-dialog').close();
});

$('place-clear').addEventListener('click', () => setPlace(null));
$('map-button').addEventListener('click', () => {
  openMap({ key: localStorage.getItem(API_KEY), query: fields.title.value.trim(), onPick: setPlace });
});

$('settings-button').addEventListener('click', () => {
  $('rate-input').value = rate;
  $('rate-input').setCustomValidity('');
  $('key-input').value = localStorage.getItem(API_KEY) ?? '';
  $('settings-dialog').showModal();
});

$('rate-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const next = parseRate($('rate-input').value);
  if (next === null) $('rate-input').setCustomValidity('0보다 큰 숫자를 입력해 주세요.');
  if (!event.target.reportValidity()) return;
  localStorage.setItem(RATE_KEY, next);
  rate = next;
  render();
  $('settings-dialog').close();
});

$('key-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const key = $('key-input').value.trim();
  if (key) localStorage.setItem(API_KEY, key);
  else localStorage.removeItem(API_KEY);
  // 구글 지도는 한 번 불러오면 키를 바꿀 수 없어 새로 연다
  location.reload();
});

$('export-button').addEventListener('click', () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([makeBackup(items)], { type: 'application/json' }));
  link.download = 'tokyo-trip.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
});

$('import-button').addEventListener('click', () => $('import-input').click());
$('import-input').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  const text = await file.text();
  event.target.value = '';
  let next;
  try {
    next = purgeCoords(parseItems(text), Date.now());
  } catch {
    alert('이 앱에서 내보낸 백업 파일이 아닙니다. 기존 일정은 그대로입니다.');
    return;
  }
  if (!confirm(`지금 일정 ${items.length}개를 지우고 파일의 일정 ${next.length}개로 바꿀까요?`)) return;
  if (saveItems(next)) $('settings-dialog').close();
});

render();
// 30일이 지나 지운 좌표를 저장소에도 반영한다
if (items.length) saveItems(items);

navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js');
