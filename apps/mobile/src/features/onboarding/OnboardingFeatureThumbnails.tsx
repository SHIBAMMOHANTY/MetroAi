import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import featureArImage from '../../../assets/images/feature-ar.jpg';
import featureCommuteImage from '../../../assets/images/feature-commute.jpg';
import featureCrowdImage from '../../../assets/images/feature-crowd.jpg';
import featurePlanImage from '../../../assets/images/feature-plan.jpg';
import { radii } from '../../theme/tokens';

export type FeatureThumbnailKind = 'plan' | 'ar' | 'crowd' | 'commute';

const THUMB_SOURCE: Record<FeatureThumbnailKind, number> = {
  plan: featurePlanImage,
  ar: featureArImage,
  crowd: featureCrowdImage,
  commute: featureCommuteImage,
};

export function FeatureThumbnail({ kind }: { readonly kind: FeatureThumbnailKind }) {
  return (
    <View style={styles.box}>
      <Image source={THUMB_SOURCE[kind]} resizeMode="cover" style={styles.image} />
      {kind === 'ar' ? (
        <View style={styles.gateBadge}>
          <Ionicons name="arrow-forward" size={10} color="#FFFFFF" />
          <Text style={styles.gateText}>Gate 3</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 96,
    height: 64,
    borderRadius: radii.md + 2,
    overflow: 'hidden',
    position: 'relative',
  },
  image: {
    width: 96,
    height: 64,
  },
  gateBadge: {
    position: 'absolute',
    top: 6,
    alignSelf: 'center',
    backgroundColor: 'rgba(17, 30, 54, 0.90)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  gateText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '700',
  },
});
