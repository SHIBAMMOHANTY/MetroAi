import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  applyOnboardingPermissions,
  detectCurrentMetroCity,
} from '../../services/permissions-adapter';
import { useSessionStore } from '../../state/session-store';

export type OnboardingStepIndex = 0 | 1 | 2 | 3;

export function useOnboardingFlow() {
  const router = useRouter();
  const selectedCityCode = useSessionStore((s) => s.selectedCityCode);
  const hasManualCitySelection = useSessionStore((s) => s.hasManualCitySelection);
  const setSelectedCityCode = useSessionStore((s) => s.setSelectedCityCode);
  const completeOnboarding = useSessionStore((s) => s.completeOnboarding);

  const [step, setStep] = useState<OnboardingStepIndex>(0);
  const [locationOptIn, setLocationOptIn] = useState(true);
  const [notificationsOptIn, setNotificationsOptIn] = useState(true);
  const [cameraOptIn, setCameraOptIn] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const goNext = () => {
    setStep((prev) => (prev < 3 ? ((prev + 1) as OnboardingStepIndex) : prev));
  };

  const goBack = () => {
    setStep((prev) => (prev > 0 ? ((prev - 1) as OnboardingStepIndex) : prev));
  };

  const handleSkip = () => {
    completeOnboarding({
      locationPermissionState: 'undetermined',
      notificationsOptIn: false,
      cameraOptIn: false,
    });
    router.replace('/(tabs)');
  };

  const handleAllowAndContinue = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const consent = await applyOnboardingPermissions({
        requestLocation: locationOptIn,
        notificationsOptIn,
        cameraOptIn,
      });

      if (
        !hasManualCitySelection &&
        (consent.locationPermissionState === 'foreground_only' ||
          consent.locationPermissionState === 'precise_granted')
      ) {
        const detected = await detectCurrentMetroCity({ requestIfNeeded: false });
        if (detected.status === 'detected') {
          setSelectedCityCode(detected.cityCode, false);
        }
      }

      completeOnboarding(consent);
      router.replace('/(tabs)');
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    step,
    selectedCityCode,
    locationOptIn,
    notificationsOptIn,
    cameraOptIn,
    isSubmitting,
    setSelectedCityCode,
    setLocationOptIn,
    setNotificationsOptIn,
    setCameraOptIn,
    goNext,
    goBack,
    handleSkip,
    handleAllowAndContinue,
  };
}
