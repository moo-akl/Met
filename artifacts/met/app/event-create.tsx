import React from "react";
import { useLocalSearchParams } from "expo-router";

import CommunityEventForm from "@/components/CommunityEventForm";

export default function CreateEventScreen() {
  const params = useLocalSearchParams<{
    mode?: string | string[];
    inviteeUid?: string | string[];
    inviteeName?: string | string[];
    inviteePhotoUrl?: string | string[];
  }>();
  const mode = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const planKind = mode === "hangout" || mode === "plan" ? "hangout" : "friends";
  const inviteeUid = Array.isArray(params.inviteeUid)
    ? params.inviteeUid[0]
    : params.inviteeUid;
  const inviteeName = Array.isArray(params.inviteeName)
    ? params.inviteeName[0]
    : params.inviteeName;
  const inviteePhotoUrl = Array.isArray(params.inviteePhotoUrl)
    ? params.inviteePhotoUrl[0]
    : params.inviteePhotoUrl;
  const initialInvitees =
    inviteeUid && inviteeName
      ? [{ id: inviteeUid, name: inviteeName, imageUri: inviteePhotoUrl || null }]
      : [];
  return (
    <CommunityEventForm
      mode="create"
      planKind={planKind}
      initialInvitees={initialInvitees}
    />
  );
}
