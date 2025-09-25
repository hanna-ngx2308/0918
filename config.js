// Configuration for Korean Tsunami Evacuation Shelter Data Visualization
// API URL from 공공데이터포털: https://www.data.go.kr/data/15025449/standard.do

window.APP_CONFIG = {
  // API configuration for tsunami evacuation shelter data
  apiUrl: 'https://www.safetydata.go.kr/disaster-data/view?dataSn=1340',
  // Fallback data URL (if API is not accessible due to CORS)
  fallbackDataUrl: 'data/sample_tsunami_data.json',
  
  // Field mappings for tsunami evacuation shelter data
  fields: {
    shelterName: '대피장소명',
    capacity: '수용인원',
    elevation: '해발고도',
    useStatus: '사용여부',
    roadAddress: '도로명상세주소',
    roadAddressCode: '도로명주소코드',
    longitude: '경도',
    latitude: '위도'
  },
  
  // Chart configurations
  charts: {
    regionTopN: 15,
    capacityBins: [0, 100, 500, 1000, 2000, 5000],
    elevationBins: [0, 10, 50, 100, 200, 500]
  },
  
  // Map configuration
  map: {
    center: [36.5, 127.5], // Center of South Korea
    zoom: 7,
    maxZoom: 18
  },
  
  // Table configuration
  table: {
    pageSize: 50
  },
  
  // UI configuration
  ui: {
    defaultLanguage: 'ko',
    numberFormat: {
      separator: ',',
      decimals: 0
    }
  }
};



