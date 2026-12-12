import { Redirect, useLocalSearchParams } from "expo-router";
import React from "react";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;

export default function CompactEventInviteRoute() {
  const { token: rawToken } = useLocalSearchParams<{ token?: string }>();
  const token = typeof rawToken === "string" ? rawToken : "";

  return (
    <Redirect
      href={
        `/event-invite/${TOKEN_PATTERN.test(token) ? encodeURIComponent(token) : "invalid"}` as never
      }
    />
  );
}
