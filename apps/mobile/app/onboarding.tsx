import React from 'react';
import { OnboardingCityStep } from '../src/features/onboarding/OnboardingCityStep';
import { OnboardingFeaturesStep } from '../src/features/onboarding/OnboardingFeaturesStep';
import { OnboardingPermissionsStep } from '../src/features/onboarding/OnboardingPermissionsStep';
import { OnboardingWelcomeStep } from '../src/features/onboarding/OnboardingWelcomeStep';
import { useOnboardingFlow } from '../src/features/onboarding/useOnboardingFlow';

export default function OnboardingScreen() {
  const flow = useOnboardingFlow();

  if (flow.step === 0) {
    return <OnboardingWelcomeStep onNext={flow.goNext} />;
  }

  if (flow.step === 1) {
    return (
      <OnboardingCityStep
        selectedCityCode={flow.selectedCityCode}
        onSelectCity={flow.setSelectedCityCode}
        onBack={flow.goBack}
        onSkip={flow.handleSkip}
        onNext={flow.goNext}
      />
    );
  }

  if (flow.step === 2) {
    return (
      <OnboardingFeaturesStep onBack={flow.goBack} onSkip={flow.handleSkip} onNext={flow.goNext} />
    );
  }

  return (
    <OnboardingPermissionsStep
      locationOptIn={flow.locationOptIn}
      notificationsOptIn={flow.notificationsOptIn}
      cameraOptIn={flow.cameraOptIn}
      isSubmitting={flow.isSubmitting}
      onChangeLocation={flow.setLocationOptIn}
      onChangeNotifications={flow.setNotificationsOptIn}
      onChangeCamera={flow.setCameraOptIn}
      onBack={flow.goBack}
      onAllowAndContinue={() => void flow.handleAllowAndContinue()}
    />
  );
}
