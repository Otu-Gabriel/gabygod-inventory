"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProfileSettings } from "./ProfileSettings";
import { AccountInformation } from "./AccountInformation";
import { AppearanceSettings } from "./AppearanceSettings";
import { SystemPreferences } from "./SystemPreferences";
import { SubscriptionSettings } from "./SubscriptionSettings";
import {
  dashboardPageSpacingClass,
  dashboardPageTitleClass,
  dashboardPageSubtitleClass,
  dashboardSettingsTabContentClass,
} from "@/lib/dashboard-card";

interface SettingsPageClientProps {
  canViewAccountInfo: boolean;
  canManageSystemSettings: boolean;
  canChangePlan: boolean;
}

export function SettingsPageClient({
  canViewAccountInfo,
  canManageSystemSettings,
  canChangePlan,
}: SettingsPageClientProps) {
  const [activeTab, setActiveTab] = useState("profile");

  // Build tabs list based on permissions
  const tabs = [
    { value: "profile", label: "Profile" },
    { value: "appearance", label: "Appearance" },
    { value: "subscription", label: "Subscription" },
    ...(canViewAccountInfo ? [{ value: "account", label: "Account" }] : []),
    ...(canManageSystemSettings
      ? [{ value: "preferences", label: "System Preferences" }]
      : []),
  ];

  const tabGridClass =
    tabs.length <= 2
      ? "grid w-full grid-cols-2"
      : tabs.length === 3
        ? "grid w-full grid-cols-3"
        : tabs.length === 4
          ? "grid w-full grid-cols-2 sm:grid-cols-4"
          : "grid w-full grid-cols-2 sm:grid-cols-3 lg:grid-cols-5";

  return (
    <div className={dashboardPageSpacingClass}>
      <div>
        <h1 className={dashboardPageTitleClass}>Settings</h1>
        <p className={dashboardPageSubtitleClass}>
          Manage your profile, appearance, subscription, and account settings
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className={tabGridClass}>
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="profile" className={dashboardSettingsTabContentClass}>
          <ProfileSettings />
        </TabsContent>

        <TabsContent value="appearance" className={dashboardSettingsTabContentClass}>
          <AppearanceSettings />
        </TabsContent>

        <TabsContent value="subscription" className={dashboardSettingsTabContentClass}>
          <SubscriptionSettings canChangePlan={canChangePlan} />
        </TabsContent>

        {canViewAccountInfo && (
          <TabsContent value="account" className={dashboardSettingsTabContentClass}>
            <AccountInformation />
          </TabsContent>
        )}

        {canManageSystemSettings && (
          <TabsContent value="preferences" className={dashboardSettingsTabContentClass}>
            <SystemPreferences />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

