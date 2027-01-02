import { getEffectiveMembershipTier } from "./communityEventCreationQuota";

export function isProfileViewNotificationSubscriber(
  subscription:
    | {
        tier: string;
        status: string;
        expiryDate: Date | null;
      }
    | undefined,
  now = new Date(),
): boolean {
  return getEffectiveMembershipTier(subscription, now) !== "free";
}
