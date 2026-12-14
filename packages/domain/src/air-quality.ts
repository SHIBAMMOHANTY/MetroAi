export type AirQualityBand =
  'good' | 'moderate' | 'sensitive' | 'unhealthy' | 'very_unhealthy' | 'hazardous' | 'unavailable';

export interface AirQualityClassification {
  readonly band: AirQualityBand;
  readonly label: string;
  readonly advisory: string;
}

/**
 * Classifies US AQI into accessible text labels and commuter advisories.
 * Never relies on color alone to convey air quality risk.
 */
export function classifyUsAqi(aqi: number | null | undefined): AirQualityClassification {
  if (aqi === null || aqi === undefined || !Number.isFinite(aqi) || aqi < 0) {
    return {
      band: 'unavailable',
      label: 'Unavailable',
      advisory: 'Live air quality feed is currently unavailable.',
    };
  }
  if (aqi <= 50) {
    return {
      band: 'good',
      label: 'Good',
      advisory: 'Clean air for walking to metro stations.',
    };
  }
  if (aqi <= 100) {
    return {
      band: 'moderate',
      label: 'Moderate',
      advisory: 'Acceptable air quality for short station walks.',
    };
  }
  if (aqi <= 150) {
    return {
      band: 'sensitive',
      label: 'Sensitive',
      advisory: 'Sensitive riders may prefer covered station exits.',
    };
  }
  if (aqi <= 200) {
    return {
      band: 'unhealthy',
      label: 'Unhealthy',
      advisory: 'Mask advised for outdoor walking segments.',
    };
  }
  if (aqi <= 300) {
    return {
      band: 'very_unhealthy',
      label: 'Very Unhealthy',
      advisory: 'Limit outdoor exposure; wear a protective mask.',
    };
  }
  return {
    band: 'hazardous',
    label: 'Hazardous',
    advisory: 'Avoid prolonged outdoor walking; wear N95.',
  };
}
