const TOKYO = { lat: 35.6812, lng: 139.7671 };
const PLACE_FIELDS = ['displayName', 'formattedAddress', 'location', 'attributions'];

const $ = (id) => document.getElementById(id);
const dialog = $('map-dialog');
const setStatus = (text) => { $('map-status').textContent = text; };

let loading = null;
let map = null;
let pins = [];
let chosen = null;
let onPick = null;
let request = 0; // 늦게 도착한 이전 응답을 버리기 위한 번호

window.gm_authFailure = () => {
  setStatus('API 키를 사용할 수 없습니다. 설정에서 키와 허용된 주소를 확인해 주세요.');
};

function loadGoogle(key) {
  loading ??= new Promise((resolve, reject) => {
    window.onGoogleMapsReady = resolve;
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({
      key, v: 'weekly', loading: 'async', callback: 'onGoogleMapsReady', language: 'ko', region: 'JP',
    })}`;
    script.onerror = () => {
      script.remove();
      loading = null;
      reject(new Error('script'));
    };
    document.head.append(script);
  });
  return loading;
}

export async function openMap({ key, query, onPick: callback }) {
  onPick = callback;
  const id = ++request;
  clearResults();
  $('search-input').value = query;
  setStatus('지도를 불러오는 중…');
  dialog.showModal();
  try {
    await loadGoogle(key);
    const { Map } = await google.maps.importLibrary('maps');
    if (!map) {
      map = new Map($('map'), {
        center: TOKYO, zoom: 12, mapId: 'DEMO_MAP_ID',
        gestureHandling: 'greedy', streetViewControl: false, mapTypeControl: false, fullscreenControl: false,
      });
      map.addListener('click', (event) => {
        if (!event.placeId) return;
        event.stop();
        pickFromMap(event.placeId);
      });
    }
    if (id === request) setStatus('검색하거나 지도에서 장소를 누르세요.');
  } catch {
    if (id === request) setStatus('지도를 불러오지 못했습니다. 인터넷 연결을 확인하고 닫았다가 다시 열어 주세요.');
  }
}

function clearResults() {
  for (const pin of pins) pin.map = null;
  pins = [];
  $('results').replaceChildren();
  choose(null);
}

function choose(place, query = '') {
  chosen = place && { place, query };
  $('pick-button').disabled = !chosen;
  for (const button of $('results').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.placeId === place?.id));
  }
}

async function showPlaces(places, query) {
  const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
  const select = (place) => {
    choose(place, query);
    map.panTo(place.location);
  };
  pins = places.map((place) => {
    const pin = new AdvancedMarkerElement({
      map, position: place.location, title: place.displayName, gmpClickable: true,
    });
    pin.addEventListener('gmp-click', () => select(place));
    return pin;
  });
  $('results').replaceChildren(...places.map((place) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.placeId = place.id;
    const detail = document.createElement('small');
    detail.textContent = [place.formattedAddress, ...(place.attributions ?? []).map((a) => a.provider)]
      .filter(Boolean).join(' · ');
    button.append(place.displayName, detail);
    button.addEventListener('click', () => select(place));
    const li = document.createElement('li');
    li.append(button);
    return li;
  }));
}

async function pickFromMap(placeId) {
  const id = ++request;
  clearResults();
  setStatus('장소를 확인하는 중…');
  try {
    const { Place } = await google.maps.importLibrary('places');
    const place = new Place({ id: placeId, requestedLanguage: 'ko' });
    await place.fetchFields({ fields: PLACE_FIELDS });
    if (id !== request) return;
    await showPlaces([place], '');
    choose(place);
    setStatus('');
  } catch (error) {
    showRequestError(id, error);
  }
}

function showRequestError(id, error) {
  console.error(error);
  if (id === request) setStatus('장소를 불러오지 못했습니다. 인터넷 연결, API 키, 하루 사용 한도를 확인해 주세요.');
}

$('search-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const query = $('search-input').value.trim();
  if (!query || !map) return;
  $('search-input').blur();
  const id = ++request;
  clearResults();
  setStatus('검색하는 중…');
  try {
    const { Place } = await google.maps.importLibrary('places');
    const { places } = await Place.searchByText({
      textQuery: query, fields: PLACE_FIELDS, locationBias: map.getCenter(),
      language: 'ko', region: 'jp', maxResultCount: 10,
    });
    if (id !== request) return;
    if (!places.length) {
      setStatus('검색 결과가 없습니다. 다른 이름으로 찾아보세요.');
      return;
    }
    await showPlaces(places, query);
    const bounds = new google.maps.LatLngBounds();
    for (const place of places) bounds.extend(place.location);
    if (places.length > 1) map.fitBounds(bounds, 40);
    else map.setOptions({ center: places[0].location, zoom: 16 });
    setStatus('');
  } catch (error) {
    showRequestError(id, error);
  }
});

$('locate-button').addEventListener('click', () => {
  if (!map) return;
  setStatus('현재 위치를 찾는 중…');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      map.setOptions({ center: { lat: coords.latitude, lng: coords.longitude }, zoom: 16 });
      setStatus('');
    },
    () => setStatus('현재 위치를 확인하지 못했습니다. 위치 권한을 확인해 주세요.'),
    { enableHighAccuracy: true, timeout: 10_000 },
  );
});

$('pick-button').addEventListener('click', () => {
  const { place, query } = chosen;
  onPick({
    placeId: place.id, lat: place.location.lat(), lng: place.location.lng(), savedAt: Date.now(),
  }, query);
  dialog.close();
});
