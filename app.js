/* eslint-disable no-undef */
(function () {
  'use strict';

  const config = window.APP_CONFIG || {};
  
  // ---------- Utilities ----------
  function normalizeValue(value) {
    if (value === null || value === undefined) return '';
    const s = String(value).trim();
    if (s === '-' || s === 'null' || s.toLowerCase() === 'na') return '';
    return s;
  }

  function parseNumber(value) {
    const num = parseFloat(normalizeValue(value));
    return isNaN(num) ? 0 : num;
  }

  function formatNumber(num) {
    return new Intl.NumberFormat('ko-KR').format(num);
  }

  function extractRegion(address) {
    if (!address) return '알 수 없음';
    const match = address.match(/^([가-힣]+(?:시|도|구|군))/);
    return match ? match[1] : '기타';
  }

  function groupCount(items, keyFn) {
    const map = new Map();
    for (const it of items) {
      const key = keyFn(it) || '(알 수 없음)';
      map.set(key, (map.get(key) || 0) + 1);
    }
    return Array.from(map, ([key, value]) => ({ key, value }))
      .sort((a, b) => b.value - a.value);
  }

  function makePalette(n) {
    const base = [
      '#5cc8ff','#7c8cff','#6ee7b7','#fbbf24','#f472b6','#60a5fa','#f87171','#34d399','#a78bfa','#f59e0b',
      '#22d3ee','#fb7185','#84cc16','#eab308','#14b8a6','#ef4444','#8b5cf6','#38bdf8','#d946ef','#10b981'
    ];
    const colors = [];
    for (let i = 0; i < n; i++) colors.push(base[i % base.length]);
    return colors;
  }

  function downloadJson(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ---------- State ----------
  let rawData = [];
  let filteredData = [];
  let map;
  let markerCluster;

  // ---------- Elements ----------
  const elFilterRegion = document.getElementById('filterRegion');
  const elFilterStatus = document.getElementById('filterStatus');
  const elCapacityRange = document.getElementById('capacityRange');
  const elSearchShelter = document.getElementById('searchShelter');
  const elReloadBtn = document.getElementById('reloadBtn');
  const elDownloadData = document.getElementById('downloadData');
  const elTableBody = document.querySelector('#dataTable tbody');
  const elTableCount = document.getElementById('tableCount');

  // Stats elements
  const elTotalShelters = document.getElementById('totalShelters');
  const elTotalCapacity = document.getElementById('totalCapacity');
  const elActiveShelters = document.getElementById('activeShelters');
  const elAvgCapacity = document.getElementById('avgCapacity');

  // ---------- Charts ----------
  let chartRegion;
  let chartCapacity;
  let chartStatus;
  let chartElevation;

  function destroyCharts() {
    for (const c of [chartRegion, chartCapacity, chartStatus, chartElevation]) {
      if (c && typeof c.destroy === 'function') c.destroy();
    }
  }

  function renderCharts() {
    destroyCharts();
    
    // Region distribution chart
    const regionCounts = groupCount(filteredData, (item) => extractRegion(item[config.fields.roadAddress]));
    const topRegions = regionCounts.slice(0, config.charts.regionTopN);
    
    chartRegion = new Chart(
      document.getElementById('chartByRegion'),
      {
        type: 'bar',
        data: {
          labels: topRegions.map((d) => d.key),
          datasets: [{
            label: '대피장소 수',
            data: topRegions.map((d) => d.value),
            backgroundColor: makePalette(topRegions.length)
          }]
        },
        options: {
          responsive: true,
          plugins: { 
            legend: { display: false },
            title: { display: true, text: '지역별 대피장소 분포' }
          },
          scales: { 
            x: { ticks: { color: '#c7d2fe', maxRotation: 45 } }, 
            y: { ticks: { color: '#c7d2fe' } } 
          }
        }
      }
    );

    // Capacity distribution chart
    const capacityData = filteredData.map(item => parseNumber(item[config.fields.capacity])).filter(c => c > 0);
    const bins = config.charts.capacityBins;
    const capacityCounts = bins.map((bin, i) => {
      const nextBin = bins[i + 1] || Infinity;
      const count = capacityData.filter(c => c >= bin && c < nextBin).length;
      const label = i === bins.length - 1 ? `${bin}+명` : `${bin}-${nextBin - 1}명`;
      return { label, count };
    }).filter(d => d.count > 0);

    chartCapacity = new Chart(
      document.getElementById('chartCapacity'),
      {
        type: 'bar',
        data: {
          labels: capacityCounts.map((d) => d.label),
          datasets: [{
            label: '대피장소 수',
            data: capacityCounts.map((d) => d.count),
            backgroundColor: makePalette(capacityCounts.length)
          }]
        },
        options: {
          responsive: true,
          plugins: { 
            legend: { display: false },
            title: { display: true, text: '수용인원 분포' }
          },
          scales: { 
            x: { ticks: { color: '#c7d2fe' } }, 
            y: { ticks: { color: '#c7d2fe' } } 
          }
        }
      }
    );

    // Status chart
    const statusCounts = groupCount(filteredData, (item) => {
      const status = normalizeValue(item[config.fields.useStatus]);
      return status === 'Y' ? '사용' : status === 'N' ? '미사용' : '상태불명';
    });

    chartStatus = new Chart(
      document.getElementById('chartStatus'),
      {
        type: 'doughnut',
        data: {
          labels: statusCounts.map((d) => d.key),
          datasets: [{
            data: statusCounts.map((d) => d.value),
            backgroundColor: ['#2ecc71', '#e74c3c', '#f39c12']
          }]
        },
        options: {
          responsive: true,
          plugins: { 
            legend: { position: 'bottom' },
            title: { display: true, text: '사용여부 현황' }
          }
        }
      }
    );

    // Elevation chart
    const elevationData = filteredData.map(item => parseNumber(item[config.fields.elevation])).filter(e => e >= 0);
    const elevationBins = config.charts.elevationBins;
    const elevationCounts = elevationBins.map((bin, i) => {
      const nextBin = elevationBins[i + 1] || Infinity;
      const count = elevationData.filter(e => e >= bin && e < nextBin).length;
      const label = i === elevationBins.length - 1 ? `${bin}m+` : `${bin}-${nextBin - 1}m`;
      return { label, count };
    }).filter(d => d.count > 0);

    chartElevation = new Chart(
      document.getElementById('chartElevation'),
      {
        type: 'bar',
        data: {
          labels: elevationCounts.map((d) => d.label),
          datasets: [{
            label: '대피장소 수',
            data: elevationCounts.map((d) => d.count),
            backgroundColor: makePalette(elevationCounts.length)
          }]
        },
        options: {
          responsive: true,
          plugins: { 
            legend: { display: false },
            title: { display: true, text: '해발고도 분포' }
          },
          scales: { 
            x: { ticks: { color: '#c7d2fe' } }, 
            y: { ticks: { color: '#c7d2fe' } } 
          }
        }
      }
    );
  }

  // ---------- Map ----------
  function initMap() {
    if (map) {
      map.remove();
    }
    
    map = L.map('map').setView(config.map.center, config.map.zoom);
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors'
    }).addTo(map);

    if (markerCluster) {
      markerCluster.clearLayers();
    } else {
      markerCluster = L.markerClusterGroup();
      map.addLayer(markerCluster);
    }

    filteredData.forEach(item => {
      const lat = parseNumber(item[config.fields.latitude]);
      const lng = parseNumber(item[config.fields.longitude]);
      
      if (lat && lng && lat >= 33 && lat <= 39 && lng >= 124 && lng <= 132) {
        const status = normalizeValue(item[config.fields.useStatus]);
        const color = status === 'Y' ? '#2ecc71' : status === 'N' ? '#e74c3c' : '#f39c12';
        
        const marker = L.circleMarker([lat, lng], {
          radius: 6,
          fillColor: color,
          color: '#fff',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.8
        });

        const capacity = parseNumber(item[config.fields.capacity]);
        const elevation = parseNumber(item[config.fields.elevation]);
        const statusText = status === 'Y' ? '사용' : status === 'N' ? '미사용' : '상태불명';
        
        marker.bindPopup(`
          <div style="font-family: Arial, sans-serif;">
            <h4 style="margin: 0 0 8px 0; color: #333;">${normalizeValue(item[config.fields.shelterName])}</h4>
            <p style="margin: 4px 0;"><strong>수용인원:</strong> ${formatNumber(capacity)}명</p>
            <p style="margin: 4px 0;"><strong>해발고도:</strong> ${formatNumber(elevation)}m</p>
            <p style="margin: 4px 0;"><strong>사용여부:</strong> ${statusText}</p>
            <p style="margin: 4px 0;"><strong>주소:</strong> ${normalizeValue(item[config.fields.roadAddress])}</p>
          </div>
        `);

        markerCluster.addLayer(marker);
      }
    });
  }

  // ---------- Table ----------
  function renderTable() {
    elTableBody.innerHTML = '';
    elTableCount.textContent = `총 ${filteredData.length}개 항목`;
    
    filteredData.slice(0, config.table.pageSize).forEach(item => {
      const tr = document.createElement('tr');
      const capacity = parseNumber(item[config.fields.capacity]);
      const elevation = parseNumber(item[config.fields.elevation]);
      const status = normalizeValue(item[config.fields.useStatus]);
      const statusText = status === 'Y' ? '사용' : status === 'N' ? '미사용' : '상태불명';
      
      tr.innerHTML = `
        <td>${normalizeValue(item[config.fields.shelterName])}</td>
        <td>${formatNumber(capacity)}명</td>
        <td>${formatNumber(elevation)}m</td>
        <td>${statusText}</td>
        <td>${normalizeValue(item[config.fields.roadAddress])}</td>
        <td>${extractRegion(item[config.fields.roadAddress])}</td>
      `;
      elTableBody.appendChild(tr);
    });
  }

  // ---------- Stats ----------
  function updateStats() {
    const totalShelters = filteredData.length;
    const totalCapacity = filteredData.reduce((sum, item) => sum + parseNumber(item[config.fields.capacity]), 0);
    const activeShelters = filteredData.filter(item => normalizeValue(item[config.fields.useStatus]) === 'Y').length;
    const avgCapacity = totalShelters > 0 ? Math.round(totalCapacity / totalShelters) : 0;

    elTotalShelters.textContent = formatNumber(totalShelters);
    elTotalCapacity.textContent = formatNumber(totalCapacity);
    elActiveShelters.textContent = formatNumber(activeShelters);
    elAvgCapacity.textContent = formatNumber(avgCapacity);
  }

  // ---------- Filters ----------
  function applyFilters() {
    const region = elFilterRegion.value;
    const status = elFilterStatus.value;
    const capacityRange = elCapacityRange.value;
    const searchTerm = elSearchShelter.value.trim().toLowerCase();

    filteredData = rawData.filter(item => {
      if (region && !extractRegion(item[config.fields.roadAddress]).includes(region)) return false;
      if (status && normalizeValue(item[config.fields.useStatus]) !== status) return false;
      if (searchTerm && !normalizeValue(item[config.fields.shelterName]).toLowerCase().includes(searchTerm)) return false;
      
      if (capacityRange) {
        const capacity = parseNumber(item[config.fields.capacity]);
        switch (capacityRange) {
          case '0-100': return capacity >= 0 && capacity < 100;
          case '100-500': return capacity >= 100 && capacity < 500;
          case '500-1000': return capacity >= 500 && capacity < 1000;
          case '1000+': return capacity >= 1000;
          default: return true;
        }
      }
      
      return true;
    });

    updateStats();
    renderCharts();
    renderTable();
    initMap();
  }

  function populateFilterOptions() {
    const regions = Array.from(new Set(rawData.map(item => extractRegion(item[config.fields.roadAddress])))).sort();
    elFilterRegion.innerHTML = '<option value="">전체 지역</option>' + 
      regions.map(region => `<option value="${region}">${region}</option>`).join('');
  }

  // ---------- Data Loading ----------
  async function loadData() {
    try {
      // Try to load from API first (may fail due to CORS)
      const response = await fetch(config.apiUrl);
      if (response.ok) {
        const data = await response.json();
        return Array.isArray(data) ? data : (data.data || []);
      }
    } catch (error) {
      console.warn('API request failed, trying fallback data:', error);
    }

    // Fallback to local data
    try {
      const response = await fetch(config.fallbackDataUrl);
      if (response.ok) {
        const data = await response.json();
        return Array.isArray(data) ? data : (data.data || []);
      }
    } catch (error) {
      console.warn('Fallback data also failed:', error);
    }

    // Generate sample data if all else fails
    return generateSampleData();
  }

  function generateSampleData() {
    const regions = ['서울특별시', '부산광역시', '대구광역시', '인천광역시', '광주광역시', '대전광역시', '울산광역시', '경기도', '강원도', '충청북도', '충청남도', '전라북도', '전라남도', '경상북도', '경상남도', '제주특별자치도'];
    const sampleData = [];
    
    for (let i = 0; i < 100; i++) {
      const region = regions[Math.floor(Math.random() * regions.length)];
      const shelterName = `${region} 대피장소 ${i + 1}`;
      const capacity = Math.floor(Math.random() * 2000) + 50;
      const elevation = Math.floor(Math.random() * 300) + 10;
      const useStatus = Math.random() > 0.2 ? 'Y' : 'N';
      const lat = 35.5 + Math.random() * 2;
      const lng = 127.0 + Math.random() * 3;
      
      sampleData.push({
        [config.fields.shelterName]: shelterName,
        [config.fields.capacity]: capacity,
        [config.fields.elevation]: elevation,
        [config.fields.useStatus]: useStatus,
        [config.fields.roadAddress]: `${region} ${region.includes('시') ? '중구' : '시'} 대피로 ${i + 1}번길`,
        [config.fields.longitude]: lng,
        [config.fields.latitude]: lat
      });
    }
    
    return sampleData;
  }

  // ---------- Initialization ----------
  async function init() {
    try {
      rawData = await loadData();
      filteredData = rawData.slice();
      
      populateFilterOptions();
      updateStats();
      renderCharts();
      renderTable();
      initMap();
      
    } catch (error) {
      console.error('Failed to initialize application:', error);
      alert('데이터를 불러오는 중 오류가 발생했습니다. 페이지를 새로고침해주세요.');
    }
  }

  // ---------- Events ----------
  elReloadBtn.addEventListener('click', init);
  elFilterRegion.addEventListener('change', applyFilters);
  elFilterStatus.addEventListener('change', applyFilters);
  elCapacityRange.addEventListener('change', applyFilters);
  elSearchShelter.addEventListener('input', applyFilters);
  elDownloadData.addEventListener('click', () => {
    if (!filteredData.length) return;
    downloadJson('tsunami_evacuation_shelters.json', filteredData);
  });

  // ---------- Boot ----------
  init();
})();



