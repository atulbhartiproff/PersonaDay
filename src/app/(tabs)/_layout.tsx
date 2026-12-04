
import { useEffect, useState } from "react";
import { NativeTabs } from "expo-router/native-tabs";

const TAB_BAR_DELAY = 500;

export default function TabLayout() {
  const [isTabBarHidden, setIsTabBarHidden] =
    useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsTabBarHidden(false);
    }, TAB_BAR_DELAY);

    return () => clearTimeout(timer);
  }, []);

  return (
    <NativeTabs
      hidden={isTabBarHidden}
      disableHiddenAnimation={false}
    >
      <NativeTabs.Trigger name="activity">
        <NativeTabs.Trigger.Label>
          Activity
        </NativeTabs.Trigger.Label>

        <NativeTabs.Trigger.Icon
          sf="figure.walk"
          md="directions_walk"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="social-link">
        <NativeTabs.Trigger.Label>
          Social Link
        </NativeTabs.Trigger.Label>

        <NativeTabs.Trigger.Icon
          sf="person.2"
          md="groups"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="tarots">
        <NativeTabs.Trigger.Label>
          Tarots
        </NativeTabs.Trigger.Label>

        <NativeTabs.Trigger.Icon
          sf="sparkles"
          md="auto_awesome"
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
