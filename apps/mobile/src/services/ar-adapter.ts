export interface ArCapabilityStatus {
  readonly supported: boolean;
  readonly reason: string;
  readonly fallbackMode: '2d_step_list';
}

export interface ArNavigationAdapter {
  checkAvailability(): Promise<ArCapabilityStatus>;
}

/**
 * Default adapter used when native ARCore/ARKit modules are not linked
 * (for example in Expo Go or unsupported hardware). Always preserves 2D fallback.
 */
export const fallbackArAdapter: ArNavigationAdapter = {
  async checkAvailability(): Promise<ArCapabilityStatus> {
    return {
      supported: false,
      reason:
        'Native AR requires an Expo development build with ARCore/ARKit. Using 2D directions.',
      fallbackMode: '2d_step_list',
    };
  },
};
