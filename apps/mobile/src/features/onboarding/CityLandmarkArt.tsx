import React from 'react';
import Svg, { Circle, Line, Path, Polygon, Rect } from 'react-native-svg';

export function CityLandmarkArt({
  cityCode,
  size = 46,
}: {
  readonly cityCode: string;
  readonly size?: number;
}) {
  const height = Math.round(size * 0.88);

  const renderArtwork = () => {
    switch (cityCode) {
      case 'delhi-ncr':
        return (
          <>
            <Rect x="12" y="46" width="40" height="5" rx="1" fill="#C49363" />
            <Rect x="17" y="16" width="30" height="30" fill="#DFB68B" />
            <Rect x="15" y="13" width="34" height="4" rx="1" fill="#C49363" />
            <Rect x="21" y="9" width="22" height="4" rx="1" fill="#D4A373" />
            <Path d="M25 46 V30 A7 7 0 0 1 39 30 V46 Z" fill="#5E3E22" />
            <Rect x="20" y="21" width="24" height="3" fill="#C49363" />
          </>
        );
      case 'mumbai':
        return (
          <>
            <Rect x="4" y="45" width="56" height="7" fill="#7CC4F8" />
            <Rect x="10" y="22" width="44" height="23" fill="#E8C27A" />
            <Rect x="21" y="15" width="22" height="30" fill="#DFB464" />
            <Polygon points="10,22 13,13 16,22" fill="#C79A4B" />
            <Polygon points="48,22 51,13 54,22" fill="#C79A4B" />
            <Path d="M26 45 V30 A6 6 0 0 1 38 30 V45 Z" fill="#5C3D1E" />
            <Path d="M13 45 V35 A3 3 0 0 1 19 35 V45 Z" fill="#5C3D1E" />
            <Path d="M45 45 V35 A3 3 0 0 1 51 35 V45 Z" fill="#5C3D1E" />
          </>
        );
      case 'bengaluru':
        return (
          <>
            <Rect x="8" y="45" width="48" height="5" fill="#94A3B8" />
            <Rect x="11" y="27" width="42" height="18" fill="#F1F5F9" />
            <Rect x="23" y="20" width="18" height="25" fill="#E2E8F0" />
            <Path d="M25 20 A7 7 0 0 1 39 20 Z" fill="#CBD5E1" />
            <Path d="M13 27 A4 4 0 0 1 21 27 Z" fill="#CBD5E1" />
            <Path d="M43 27 A4 4 0 0 1 51 27 Z" fill="#CBD5E1" />
            <Rect x="26" y="30" width="2" height="15" fill="#94A3B8" />
            <Rect x="31" y="30" width="2" height="15" fill="#94A3B8" />
            <Rect x="36" y="30" width="2" height="15" fill="#94A3B8" />
          </>
        );
      case 'chennai':
        return (
          <>
            <Rect x="13" y="44" width="38" height="6" fill="#C2410C" />
            <Polygon points="15,44 21,36 43,36 49,44" fill="#EF4444" />
            <Polygon points="18,36 23,28 41,28 46,36" fill="#F59E0B" />
            <Polygon points="21,28 25,20 39,20 43,28" fill="#10B981" />
            <Polygon points="24,20 27,12 37,12 40,20" fill="#EAB308" />
            <Rect x="28" y="8" width="8" height="4" rx="1" fill="#D97706" />
            <Rect x="29" y="40" width="6" height="10" fill="#451A03" />
          </>
        );
      case 'kolkata':
        return (
          <>
            <Rect x="4" y="44" width="56" height="8" fill="#7CC4F8" />
            <Rect x="6" y="34" width="52" height="4" fill="#475569" />
            <Polygon points="16,34 21,14 26,34" fill="none" stroke="#3B5F88" strokeWidth="3" />
            <Polygon points="38,34 43,14 48,34" fill="none" stroke="#3B5F88" strokeWidth="3" />
            <Line x1="21" y1="14" x2="32" y2="26" stroke="#5A7FA8" strokeWidth="2.2" />
            <Line x1="43" y1="14" x2="32" y2="26" stroke="#5A7FA8" strokeWidth="2.2" />
            <Line x1="8" y1="34" x2="21" y2="14" stroke="#5A7FA8" strokeWidth="2" />
            <Line x1="56" y1="34" x2="43" y2="14" stroke="#5A7FA8" strokeWidth="2" />
            <Rect x="29" y="31" width="6" height="3" fill="#EF4444" />
          </>
        );
      case 'hyderabad':
        return (
          <>
            <Rect x="16" y="24" width="32" height="24" fill="#E7D8B9" />
            <Rect x="15" y="12" width="5" height="36" fill="#D6C29B" />
            <Rect x="44" y="12" width="5" height="36" fill="#D6C29B" />
            <Circle cx="17.5" cy="11" r="3" fill="#CBB58E" />
            <Circle cx="46.5" cy="11" r="3" fill="#CBB58E" />
            <Path d="M26 48 V33 A6 6 0 0 1 38 33 V48 Z" fill="#6B4F2B" />
            <Rect x="19" y="21" width="26" height="3" fill="#CBB58E" />
          </>
        );
      case 'pune':
        return (
          <>
            <Rect x="12" y="24" width="40" height="24" fill="#B56A48" />
            <Rect x="9" y="20" width="9" height="28" rx="3" fill="#9E5636" />
            <Rect x="46" y="20" width="9" height="28" rx="3" fill="#9E5636" />
            <Rect x="22" y="16" width="20" height="8" fill="#C67B59" />
            <Path d="M26 48 V33 A6 6 0 0 1 38 33 V48 Z" fill="#5B3220" />
          </>
        );
      case 'ahmedabad':
        return (
          <>
            <Rect x="8" y="22" width="48" height="26" fill="#C69764" />
            <Rect x="6" y="18" width="52" height="5" fill="#9E6E3F" />
            <Path d="M12 48 V34 A4.5 4.5 0 0 1 21 34 V48 Z" fill="#4A2E14" />
            <Path d="M27.5 48 V32 A4.5 4.5 0 0 1 36.5 32 V48 Z" fill="#4A2E14" />
            <Path d="M43 48 V34 A4.5 4.5 0 0 1 52 34 V48 Z" fill="#4A2E14" />
          </>
        );
      case 'kochi':
        return (
          <>
            <Rect x="4" y="42" width="56" height="10" fill="#67B7E1" />
            <Line x1="12" y1="42" x2="28" y2="14" stroke="#9C5A3C" strokeWidth="3.5" />
            <Line x1="28" y1="14" x2="50" y2="28" stroke="#D97706" strokeWidth="2.5" />
            <Line x1="28" y1="14" x2="36" y2="38" stroke="#94A3B8" strokeWidth="1.5" />
            <Line x1="50" y1="28" x2="36" y2="38" stroke="#94A3B8" strokeWidth="1.5" />
            <Polygon points="34,38 52,32 48,42" fill="#E2E8F0" opacity="0.85" />
          </>
        );
      case 'jaipur':
        return (
          <>
            <Rect x="12" y="38" width="40" height="12" fill="#E07A74" />
            <Rect x="16" y="28" width="32" height="10" fill="#EB8B85" />
            <Rect x="21" y="19" width="22" height="9" fill="#E07A74" />
            <Rect x="26" y="11" width="12" height="8" fill="#C45A54" />
            <Circle cx="22" cy="33" r="1.8" fill="#7F1D1D" />
            <Circle cx="32" cy="33" r="1.8" fill="#7F1D1D" />
            <Circle cx="42" cy="33" r="1.8" fill="#7F1D1D" />
            <Circle cx="27" cy="23" r="1.8" fill="#7F1D1D" />
            <Circle cx="37" cy="23" r="1.8" fill="#7F1D1D" />
          </>
        );
      case 'lucknow':
        return (
          <>
            <Rect x="12" y="20" width="40" height="29" fill="#DEC498" />
            <Rect x="10" y="12" width="6" height="37" fill="#BFA06E" />
            <Rect x="48" y="12" width="6" height="37" fill="#BFA06E" />
            <Path d="M22 20 A10 10 0 0 1 42 20 Z" fill="#C9A875" />
            <Path d="M24 49 V31 A8 8 0 0 1 40 31 V49 Z" fill="#5E4523" />
          </>
        );
      case 'kanpur':
        return (
          <>
            <Rect x="10" y="34" width="44" height="15" fill="#F8FAFC" />
            <Polygon points="24,34 32,12 40,34" fill="#FFFFFF" />
            <Polygon points="12,34 17,20 22,34" fill="#E2E8F0" />
            <Polygon points="42,34 47,20 52,34" fill="#E2E8F0" />
            <Circle cx="32" cy="11" r="2" fill="#F59E0B" />
            <Rect x="29" y="38" width="6" height="11" fill="#94A3B8" />
          </>
        );
      case 'agra':
        return (
          <>
            <Rect x="10" y="45" width="44" height="5" fill="#CBD5E1" />
            <Rect x="18" y="27" width="28" height="18" fill="#FFFFFF" />
            <Path d="M23 27 C23 16 41 16 41 27 Z" fill="#F8FAFC" />
            <Line x1="32" y1="11" x2="32" y2="17" stroke="#94A3B8" strokeWidth="2" />
            <Rect x="12" y="19" width="3" height="26" fill="#E2E8F0" />
            <Rect x="49" y="19" width="3" height="26" fill="#E2E8F0" />
            <Path d="M27 45 V34 A5 5 0 0 1 37 34 V45 Z" fill="#94A3B8" />
          </>
        );
      case 'noida':
        return (
          <>
            <Rect x="10" y="20" width="12" height="30" rx="1" fill="#4F46E5" />
            <Rect x="25" y="10" width="14" height="40" rx="1" fill="#0EA5E9" />
            <Rect x="42" y="16" width="12" height="34" rx="1" fill="#10B981" />
            <Rect x="28" y="15" width="3" height="4" fill="#E0F2FE" />
            <Rect x="33" y="15" width="3" height="4" fill="#E0F2FE" />
            <Rect x="28" y="23" width="3" height="4" fill="#E0F2FE" />
            <Rect x="33" y="23" width="3" height="4" fill="#E0F2FE" />
          </>
        );
      case 'nagpur':
        return (
          <>
            <Rect x="10" y="38" width="44" height="12" fill="#E2E8F0" />
            <Path d="M14 38 A18 18 0 0 1 50 38 Z" fill="#FFFFFF" />
            <Line x1="32" y1="10" x2="32" y2="20" stroke="#1E40AF" strokeWidth="2" />
            <Polygon points="32,10 40,13 32,16" fill="#2563EB" />
            <Rect x="16" y="42" width="5" height="8" fill="#64748B" />
            <Rect x="29" y="42" width="6" height="8" fill="#64748B" />
            <Rect x="43" y="42" width="5" height="8" fill="#64748B" />
          </>
        );
      case 'navi-mumbai':
        return (
          <>
            <Rect x="4" y="42" width="56" height="9" fill="#67B7E1" />
            <Rect x="32" y="14" width="10" height="28" rx="1" fill="#4F46E5" />
            <Rect x="44" y="20" width="10" height="22" rx="1" fill="#2563EB" />
            <Line x1="18" y1="31" x2="18" y2="42" stroke="#EC4899" strokeWidth="2" />
            <Circle cx="18" cy="28" r="5" fill="#F472B6" />
            <Path d="M20 24 Q24 16 17 17" fill="none" stroke="#EC4899" strokeWidth="2.5" />
          </>
        );
      case 'bhopal':
        return (
          <>
            <Rect x="12" y="26" width="40" height="23" fill="#DC7684" />
            <Rect x="10" y="11" width="5" height="38" fill="#B55060" />
            <Rect x="49" y="11" width="5" height="38" fill="#B55060" />
            <Path d="M21 26 A6 6 0 0 1 31 26 Z" fill="#FFFFFF" />
            <Path d="M33 26 A6 6 0 0 1 43 26 Z" fill="#FFFFFF" />
            <Path d="M27 49 V36 A5 5 0 0 1 37 36 V49 Z" fill="#5E1D29" />
          </>
        );
      case 'indore':
        return (
          <>
            <Rect x="12" y="15" width="40" height="35" rx="2" fill="#C99E67" />
            <Rect x="16" y="20" width="6" height="5" fill="#5E3E22" />
            <Rect x="29" y="20" width="6" height="5" fill="#5E3E22" />
            <Rect x="42" y="20" width="6" height="5" fill="#5E3E22" />
            <Rect x="16" y="29" width="6" height="5" fill="#5E3E22" />
            <Rect x="29" y="29" width="6" height="5" fill="#5E3E22" />
            <Rect x="42" y="29" width="6" height="5" fill="#5E3E22" />
            <Path d="M27 50 V39 A5 5 0 0 1 37 39 V50 Z" fill="#5E3E22" />
          </>
        );
      case 'patna':
        return (
          <>
            <Rect x="10" y="44" width="44" height="6" fill="#A8926B" />
            <Path d="M14 44 C14 14 50 14 50 44 Z" fill="#DFCCA8" />
            <Path d="M20 44 C26 32 38 24 44 19" fill="none" stroke="#9C845C" strokeWidth="2.2" />
            <Rect x="29" y="38" width="6" height="12" fill="#5E492B" />
          </>
        );
      case 'meerut':
        return (
          <>
            <Rect x="18" y="42" width="28" height="8" fill="#9E593B" />
            <Rect x="24" y="16" width="16" height="28" fill="#C67B59" />
            <Polygon points="22,16 32,7 42,16" fill="#9E593B" />
            <Circle cx="32" cy="24" r="5" fill="#FFFFFF" />
            <Line x1="32" y1="24" x2="32" y2="21" stroke="#1E293B" strokeWidth="1.5" />
            <Line x1="32" y1="24" x2="34.5" y2="24" stroke="#1E293B" strokeWidth="1.5" />
          </>
        );
      case 'bhubaneswar':
        return (
          <>
            <Rect x="14" y="44" width="36" height="6" fill="#9A4E22" />
            <Path d="M20 44 Q22 14 32 10 Q42 14 44 44 Z" fill="#D98A4E" />
            <Rect x="27" y="7" width="10" height="4" rx="2" fill="#B56830" />
            <Circle cx="32" cy="5" r="2" fill="#F59E0B" />
            <Rect x="28" y="35" width="8" height="15" fill="#5E2D10" />
          </>
        );
      default:
        return (
          <>
            <Rect x="10" y="43" width="44" height="5" rx="2" fill="#94A3B8" />
            <Rect x="18" y="12" width="28" height="31" rx="8" fill="#E2E8F0" />
            <Rect x="22" y="17" width="20" height="12" rx="4" fill="#1E3A8A" />
            <Rect x="18" y="31" width="28" height="5" fill="#2563EB" />
            <Circle cx="23" cy="39" r="2.2" fill="#F8FAFC" />
            <Circle cx="41" cy="39" r="2.2" fill="#F8FAFC" />
          </>
        );
    }
  };

  return (
    <Svg width={size} height={height} viewBox="0 0 64 56">
      {renderArtwork()}
    </Svg>
  );
}
