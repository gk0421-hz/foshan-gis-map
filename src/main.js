import 'ol/ol.css';
import './style.css';

import Feature from 'ol/Feature.js';
import OlMap from 'ol/Map.js';
import View from 'ol/View.js';
import Overlay from 'ol/Overlay.js';
import GeoJSON from 'ol/format/GeoJSON.js';
import { defaults as defaultControls, ScaleLine } from 'ol/control.js';
import { circular } from 'ol/geom/Polygon.js';
import VectorLayer from 'ol/layer/Vector.js';
import TileLayer from 'ol/layer/Tile.js';
import OSM from 'ol/source/OSM.js';
import VectorSource from 'ol/source/Vector.js';
import {
  Circle as CircleStyle,
  Fill,
  Stroke,
  Style,
  Text,
} from 'ol/style.js';
import { fromLonLat, toLonLat } from 'ol/proj.js';
import { getDistance } from 'ol/sphere.js';
import rawGeoJson from './data/facilities.geojson?raw';

const CATEGORY_CONFIG = {
  all: {
    label: '全部',
    color: '#376b66',
    glyph: '全',
  },
  government: {
    label: '政务服务',
    color: '#536f91',
    glyph: '政',
  },
  culture: {
    label: '文化地标',
    color: '#8b67d0',
    glyph: '文',
  },
  park: {
    label: '公园绿地',
    color: '#30956f',
    glyph: '园',
  },
  medical: {
    label: '医疗机构',
    color: '#dc5b70',
    glyph: '医',
  },
  transport: {
    label: '交通站点',
    color: '#2e7fc2',
    glyph: '行',
  },
};

const DISTRICT_ORDER = ['禅城区', '南海区', '顺德区', '三水区', '高明区'];

const state = {
  category: 'all',
  query: '',
  selectedId: null,
  radiusCenter: null,
  radiusKm: 3,
};

const ui = {
  totalCount: document.querySelector('#total-count'),
  visibleCount: document.querySelector('#visible-count'),
  resultSummary: document.querySelector('#result-summary'),
  facilityList: document.querySelector('#facility-list'),
  categoryChips: document.querySelector('#category-chips'),
  legendItems: document.querySelector('#legend-items'),
  searchInput: document.querySelector('#search-input'),
  resetFilters: document.querySelector('#reset-filters'),
  radiusSelect: document.querySelector('#radius-select'),
  analyzeButton: document.querySelector('#analyze-button'),
  clearAnalysis: document.querySelector('#clear-analysis'),
  analysisHint: document.querySelector('#analysis-hint'),
  popup: document.querySelector('#popup'),
  popupContent: document.querySelector('#popup-content'),
  popupClose: document.querySelector('#popup-close'),
  coordinateReadout: document.querySelector('#coordinate-readout'),
  tileStatus: document.querySelector('#tile-status'),
  tileWarning: document.querySelector('#tile-warning'),
};

const geoJsonData = JSON.parse(rawGeoJson);
const geoJsonFormat = new GeoJSON();
const features = geoJsonFormat.readFeatures(geoJsonData, {
  dataProjection: 'EPSG:4326',
  featureProjection: 'EPSG:3857',
});
features.forEach((feature) => feature.setId(feature.get('id')));

const featureById = new Map(features.map((feature) => [feature.getId(), feature]));
const baseExtent = new VectorSource({ features }).getExtent();

const styleCache = new Map();
function featureStyle(feature) {
  const category = feature.get('category');
  const selected = feature.getId() === state.selectedId;
  const cacheKey = `${category}-${selected ? 'selected' : 'normal'}`;
  if (styleCache.has(cacheKey)) {
    return styleCache.get(cacheKey);
  }
  const config = CATEGORY_CONFIG[category] || CATEGORY_CONFIG.all;
  const style = new Style({
    zIndex: selected ? 20 : 10,
    image: new CircleStyle({
      radius: selected ? 12 : 10,
      fill: new Fill({ color: config.color }),
      stroke: new Stroke({
        color: '#ffffff',
        width: selected ? 3.5 : 2.5,
      }),
      text: new Text({
        text: config.glyph,
        font: '700 10px "Microsoft YaHei UI", "PingFang SC", sans-serif',
        fill: new Fill({ color: '#ffffff' }),
        textBaseline: 'middle',
        offsetY: 0,
      }),
    }),
  });
  styleCache.set(cacheKey, style);
  return style;
}

const baseLayer = new TileLayer({
  source: new OSM({
    maxZoom: 19,
    crossOrigin: 'anonymous',
    attributions:
      '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
  }),
});

const facilitiesSource = new VectorSource({ features });
const facilitiesLayer = new VectorLayer({
  source: facilitiesSource,
  style: featureStyle,
  declutter: true,
});

const analysisSource = new VectorSource();
const analysisLayer = new VectorLayer({
  source: analysisSource,
  style: new Style({
    fill: new Fill({ color: 'rgba(13, 101, 96, 0.10)' }),
    stroke: new Stroke({
      color: '#0d6560',
      width: 2,
      lineDash: [8, 6],
    }),
  }),
  zIndex: 3,
});

const popupOverlay = new Overlay({
  element: ui.popup,
  positioning: 'bottom-center',
  offset: [0, -16],
  stopEvent: true,
  autoPan: {
    animation: { duration: 260 },
    margin: 34,
  },
});

const map = new OlMap({
  target: 'map',
  layers: [baseLayer, analysisLayer, facilitiesLayer],
  overlays: [popupOverlay],
  controls: defaultControls({
    zoom: true,
    rotate: false,
    attribution: true,
  }).extend([
    new ScaleLine({
      units: 'metric',
      bar: false,
      text: true,
      minWidth: 110,
    }),
  ]),
  view: new View({
    center: fromLonLat([113.12, 22.985]),
    zoom: 10.25,
    minZoom: 5,
    maxZoom: 19,
    constrainResolution: false,
  }),
});

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function coordinateText(feature) {
  const [lon, lat] = toLonLat(feature.getGeometry().getCoordinates());
  return `${lon.toFixed(4)}°E, ${lat.toFixed(4)}°N`;
}

function distanceFromCenter(feature) {
  if (!state.radiusCenter) {
    return null;
  }
  const [lon, lat] = toLonLat(feature.getGeometry().getCoordinates());
  return getDistance([state.radiusCenter.lon, state.radiusCenter.lat], [lon, lat]);
}

function matchesBaseFilters(feature) {
  const categoryMatch =
    state.category === 'all' || feature.get('category') === state.category;
  if (!categoryMatch) {
    return false;
  }
  const query = state.query.trim().toLowerCase();
  if (!query) {
    return true;
  }
  return ['name', 'district', 'address', 'description'].some((key) =>
    String(feature.get(key) || '').toLowerCase().includes(query),
  );
}

function getVisibleEntries() {
  const entries = [];
  for (const feature of features) {
    if (!matchesBaseFilters(feature)) {
      continue;
    }
    const distance = distanceFromCenter(feature);
    if (
      state.radiusCenter &&
      distance !== null &&
      distance > state.radiusKm * 1000
    ) {
      continue;
    }
    entries.push({ feature, distance });
  }

  if (state.radiusCenter) {
    entries.sort((a, b) => a.distance - b.distance);
  } else {
    entries.sort((a, b) => {
      const districtDiff =
        DISTRICT_ORDER.indexOf(a.feature.get('district')) -
        DISTRICT_ORDER.indexOf(b.feature.get('district'));
      if (districtDiff !== 0) {
        return districtDiff;
      }
      return String(a.feature.get('name')).localeCompare(
        String(b.feature.get('name')),
        'zh-CN',
      );
    });
  }
  return entries;
}

function formatDistance(meters) {
  if (meters === null || meters === undefined) {
    return '';
  }
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

function buildCategoryChips() {
  const total = features.length;
  for (const [key, config] of Object.entries(CATEGORY_CONFIG)) {
    const count =
      key === 'all'
        ? total
        : features.filter((feature) => feature.get('category') === key).length;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `category-chip${key === state.category ? ' is-active' : ''}`;
    button.dataset.category = key;
    button.setAttribute('aria-pressed', String(key === state.category));
    button.style.setProperty('--chip-color', config.color);

    const dot = document.createElement('span');
    dot.className = 'chip-dot';
    const label = document.createElement('span');
    label.textContent = config.label;
    const countBadge = document.createElement('span');
    countBadge.className = 'chip-count';
    countBadge.textContent = String(count);
    button.append(dot, label, countBadge);
    button.addEventListener('click', () => {
      state.category = key;
      updateCategoryChipState();
      renderResults();
    });
    ui.categoryChips.appendChild(button);
  }
}

function updateCategoryChipState() {
  ui.categoryChips.querySelectorAll('.category-chip').forEach((button) => {
    const active = button.dataset.category === state.category;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function buildLegend() {
  Object.entries(CATEGORY_CONFIG)
    .filter(([key]) => key !== 'all')
    .forEach(([, config]) => {
      const item = document.createElement('div');
      item.className = 'legend-item';
      const symbol = document.createElement('span');
      symbol.className = 'legend-symbol';
      symbol.style.setProperty('--legend-color', config.color);
      symbol.textContent = config.glyph;
      const label = document.createElement('span');
      label.textContent = config.label;
      item.append(symbol, label);
      ui.legendItems.appendChild(item);
    });
}

function renderList(entries) {
  ui.facilityList.replaceChildren();
  if (entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent =
      '没有找到符合条件的设施。请调整关键词、设施分类或分析范围。';
    ui.facilityList.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const { feature, distance } of entries) {
    const id = feature.getId();
    const category = feature.get('category');
    const config = CATEGORY_CONFIG[category] || CATEGORY_CONFIG.all;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `facility-card${id === state.selectedId ? ' is-selected' : ''}`;
    button.dataset.facilityId = id;
    button.setAttribute('aria-label', `查看${feature.get('name')}详情`);

    const marker = document.createElement('span');
    marker.className = 'card-marker';
    marker.style.setProperty('--marker-color', config.color);

    const main = document.createElement('span');
    main.className = 'card-main';
    const titleRow = document.createElement('span');
    titleRow.className = 'card-title-row';
    const title = document.createElement('span');
    title.className = 'card-title';
    title.textContent = feature.get('name');
    const categoryLabel = document.createElement('span');
    categoryLabel.className = 'card-category';
    categoryLabel.textContent = config.label;
    titleRow.append(title, categoryLabel);
    const address = document.createElement('span');
    address.className = 'card-address';
    address.textContent = feature.get('address');
    main.append(titleRow, address);

    const right = document.createElement('span');
    right.className = 'card-right';
    const district = document.createElement('span');
    district.className = 'card-district';
    district.textContent = feature.get('district');
    right.appendChild(district);
    if (distance !== null) {
      const distanceLabel = document.createElement('span');
      distanceLabel.className = 'card-distance';
      distanceLabel.textContent = `${formatDistance(distance)} · 范围内`;
      right.appendChild(distanceLabel);
    }

    button.append(marker, main, right);
    button.addEventListener('click', () => {
      selectFeature(feature, { fly: true, scrollCard: true });
    });
    fragment.appendChild(button);
  }
  ui.facilityList.appendChild(fragment);
}

function renderResults() {
  const entries = getVisibleEntries();
  ui.visibleCount.textContent = String(entries.length);
  ui.totalCount.textContent = String(features.length);
  renderList(entries);

  const categoryLabel = CATEGORY_CONFIG[state.category].label;
  if (state.radiusCenter) {
    ui.resultSummary.textContent = `${state.radiusCenter.name} ${state.radiusKm} km 内 · ${entries.length} 个`;
  } else if (state.query.trim()) {
    ui.resultSummary.textContent = `搜索“${state.query.trim()}” · ${entries.length} 个`;
  } else if (state.category !== 'all') {
    ui.resultSummary.textContent = `${categoryLabel} · ${entries.length} 个`;
  } else {
    ui.resultSummary.textContent = `全部设施 · ${entries.length} 个`;
  }
  updateAnalysisControls();
}

function renderPopup(feature) {
  const config =
    CATEGORY_CONFIG[feature.get('category')] || CATEGORY_CONFIG.all;
  ui.popupContent.innerHTML = `
    <span class="popup-category" style="--popup-color: ${config.color}">
      <span class="chip-dot" style="--chip-color: ${config.color}"></span>
      ${escapeHtml(config.label)} · ${escapeHtml(feature.get('district'))}
    </span>
    <h3 class="popup-title">${escapeHtml(feature.get('name'))}</h3>
    <p class="popup-address">${escapeHtml(feature.get('address'))}</p>
    <p class="popup-description">${escapeHtml(feature.get('description'))}</p>
    <div class="popup-coordinate">${coordinateText(feature)} · EPSG:4326</div>
  `;
}

function selectFeature(feature, { fly = false, scrollCard = false } = {}) {
  state.selectedId = feature.getId();
  facilitiesLayer.changed();
  renderPopup(feature);
  popupOverlay.setPosition(feature.getGeometry().getCoordinates());
  renderResults();

  if (fly) {
    map.getView().animate({
      center: feature.getGeometry().getCoordinates(),
      zoom: Math.max(map.getView().getZoom(), 13.25),
      duration: 600,
    });
  }
  if (scrollCard) {
    requestAnimationFrame(() => {
      const selectedCard = ui.facilityList.querySelector('.is-selected');
      selectedCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }
}

function clearSelection() {
  state.selectedId = null;
  popupOverlay.setPosition(undefined);
  facilitiesLayer.changed();
  renderResults();
}

function updateAnalysisControls() {
  const selected = state.selectedId
    ? featureById.get(state.selectedId)
    : undefined;
  ui.analyzeButton.disabled = !selected;
  ui.analyzeButton.textContent = selected
    ? state.radiusCenter && state.radiusCenter.featureId === selected.getId()
      ? `更新 ${state.radiusKm} km 范围`
      : `查找 ${state.radiusKm} km 内设施`
    : '请先选择中心点';
  ui.clearAnalysis.classList.toggle('hidden', !state.radiusCenter);

  if (state.radiusCenter) {
    ui.analysisHint.textContent = `当前以“${state.radiusCenter.name}”为中心，筛选 ${state.radiusKm} km 范围内的设施。选择其他设施后可点击按钮更新分析中心。`;
  } else if (selected) {
    ui.analysisHint.textContent = `已选择“${selected.get('name')}”，点击按钮生成缓冲区并筛选附近设施。`;
  } else {
    ui.analysisHint.textContent =
      '点击地图点位或下方设施卡片，以该设施为中心生成范围圆并筛选附近点位。';
  }
}

function applyAnalysis() {
  const feature = featureById.get(state.selectedId);
  if (!feature) {
    return;
  }
  const [lon, lat] = toLonLat(feature.getGeometry().getCoordinates());
  state.radiusCenter = {
    featureId: feature.getId(),
    name: feature.get('name'),
    lon,
    lat,
  };
  state.radiusKm = Number(ui.radiusSelect.value);
  analysisSource.clear();
  const geometry = circular([lon, lat], state.radiusKm * 1000, 96).transform(
    'EPSG:4326',
    'EPSG:3857',
  );
  const analysisFeature = new Feature({ geometry });
  analysisFeature.setId('analysis-buffer');
  analysisSource.addFeature(analysisFeature);

  renderResults();
  map.getView().fit(geometry.getExtent(), {
    padding: [96, 96, 110, 96],
    duration: 650,
    maxZoom: state.radiusKm === 1 ? 14.35 : 13.3,
  });
}

function clearAnalysis({ resetView = false } = {}) {
  state.radiusCenter = null;
  analysisSource.clear();
  renderResults();
  if (resetView) {
    map.getView().fit(baseExtent, {
      padding: [90, 90, 100, 90],
      duration: 550,
      maxZoom: 10.25,
    });
  }
}

function resetAll() {
  state.category = 'all';
  state.query = '';
  ui.searchInput.value = '';
  updateCategoryChipState();
  clearAnalysis({ resetView: true });
  clearSelection();
  map.getView().animate(
    {
      center: fromLonLat([113.12, 22.985]),
      zoom: 10.25,
      duration: 550,
    },
  );
}

ui.searchInput.addEventListener('input', (event) => {
  state.query = event.target.value;
  renderResults();
});

ui.resetFilters.addEventListener('click', resetAll);
ui.analyzeButton.addEventListener('click', applyAnalysis);
ui.clearAnalysis.addEventListener('click', () => clearAnalysis());
ui.popupClose.addEventListener('click', clearSelection);
ui.radiusSelect.addEventListener('change', () => {
  state.radiusKm = Number(ui.radiusSelect.value);
  if (state.radiusCenter) {
    applyAnalysis();
  } else {
    updateAnalysisControls();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (state.radiusCenter) {
      clearAnalysis();
    } else if (state.selectedId) {
      clearSelection();
    }
  }
});

map.on('singleclick', (event) => {
  const clickedFeature = map.forEachFeatureAtPixel(
    event.pixel,
    (feature, layer) => (layer === facilitiesLayer ? feature : null),
    { hitTolerance: 7 },
  );
  if (clickedFeature) {
    selectFeature(clickedFeature, { scrollCard: true });
  }
});

let pointerFrame = null;
map.on('pointermove', (event) => {
  if (event.dragging || pointerFrame) {
    return;
  }
  pointerFrame = requestAnimationFrame(() => {
    const [lon, lat] = toLonLat(event.coordinate);
    ui.coordinateReadout.textContent = `${lon.toFixed(4)}°E, ${lat.toFixed(4)}°N`;
    pointerFrame = null;
  });
});

const tileSource = baseLayer.getSource();
let firstTileLoaded = false;
tileSource.on('tileloadend', () => {
  if (!firstTileLoaded) {
    firstTileLoaded = true;
    ui.tileStatus.classList.add('is-ready');
    ui.tileStatus.lastChild.textContent = ' 底图已连接';
    ui.tileWarning.hidden = true;
  }
});
tileSource.on('tileloaderror', () => {
  if (!firstTileLoaded) {
    ui.tileStatus.classList.add('is-error');
    ui.tileStatus.lastChild.textContent = ' 底图受限';
    ui.tileWarning.hidden = false;
  }
});

buildCategoryChips();
buildLegend();
renderResults();
selectFeature(featureById.get('zumiao'), { fly: false, scrollCard: false });

// Expose a small read-only diagnostic API for UI tests and technical demonstration.
window.foshanMapDemo = {
  getState: () => ({ ...state }),
  getVisibleIds: () => getVisibleEntries().map(({ feature }) => feature.getId()),
  getFeatureCount: () => features.length,
};
