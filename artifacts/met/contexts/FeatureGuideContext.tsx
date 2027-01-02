import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useSegments } from "expo-router";

import { FeatureGuide } from "@/components/FeatureGuide";
import { useApp } from "@/contexts/AppContext";
import { isStoreDemoAuthenticated } from "@/lib/storeDemo";
import { loadFeatureGuideSeen, saveFeatureGuideSeen } from "@/lib/storage";

type FeatureGuideContextValue = {
  openFeatureGuide: () => void;
};

const FeatureGuideContext = createContext<FeatureGuideContextValue | null>(null);

export function FeatureGuideProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const {
    ready,
    authedUid,
    profile,
    permissionsCompleted,
    accountLifecycle,
  } = useApp();
  const segments = useSegments();
  const [visible, setVisible] = useState(false);
  const autoShownUsers = useRef(new Set<string>());
  const isHomeTab =
    segments[0] === "(tabs)" &&
    segments[1] === undefined;

  const openFeatureGuide = useCallback(() => {
    setVisible(true);
  }, []);

  const closeFeatureGuide = useCallback(() => {
    setVisible(false);
  }, []);

  useEffect(() => {
    if (
      !ready ||
      !authedUid ||
      !profile ||
      !permissionsCompleted ||
      accountLifecycle.status !== "active" ||
      isStoreDemoAuthenticated() ||
      !isHomeTab ||
      autoShownUsers.current.has(authedUid)
    ) {
      return;
    }

    const uid = authedUid;
    let cancelled = false;
    let promptOpened = false;
    autoShownUsers.current.add(uid);

    void (async () => {
      try {
        const alreadySeen = await loadFeatureGuideSeen(uid);
        if (cancelled || alreadySeen) return;
        promptOpened = true;
        setVisible(true);
        void saveFeatureGuideSeen(uid).catch((error) => {
          console.warn("[feature-guide] could not save first-use state", error);
        });
      } catch (error) {
        console.warn("[feature-guide] could not load first-use state", error);
        if (!cancelled) {
          promptOpened = true;
          setVisible(true);
          void saveFeatureGuideSeen(uid).catch(() => {});
        }
      }
    })();

    return () => {
      cancelled = true;
      if (!promptOpened) autoShownUsers.current.delete(uid);
    };
  }, [
    accountLifecycle.status,
    authedUid,
    isHomeTab,
    permissionsCompleted,
    profile,
    ready,
  ]);

  return (
    <FeatureGuideContext.Provider value={{ openFeatureGuide }}>
      {children}
      <FeatureGuide visible={visible} onClose={closeFeatureGuide} />
    </FeatureGuideContext.Provider>
  );
}

export function useFeatureGuide(): FeatureGuideContextValue {
  const context = useContext(FeatureGuideContext);
  if (!context) {
    throw new Error("useFeatureGuide must be used within FeatureGuideProvider");
  }
  return context;
}
