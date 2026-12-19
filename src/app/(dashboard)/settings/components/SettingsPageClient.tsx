"use client";

import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProfileSettings } from "./ProfileSettings";
import { AccountInformation } from "./AccountInformation";
import { AppearanceSettings } from "./AppearanceSettings";
import { SystemPreferences } from "./SystemPreferences";
import { BranchesSettings } from "./BranchesSettings";
import { SubscriptionSettings } from "./SubscriptionSettings";
import {
  dashboardPageSpacingClass,
  dashboardPageTitleClass,
  dashboardPageSubtitleClass,
  dashboardSettingsTabContentClass,
  dashboardTabsListClass,
  dashboardTabsTriggerClass,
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
    ...(canChangePlan ? [{ value: "subscription", label: "Subscription" }] : []),
    ...(canViewAccountInfo ? [{ value: "account", label: "Account" }] : []),
    ...(canManageSystemSettings
      ? [
          { value: "branches", label: "Branches" },
          { value: "preferences", label: "System Preferences" },
        ]
      : []),
  ];

  const tabGridClass = `${dashboardTabsListClass} sm:flex-wrap`;

  return (
    <div className={dashboardPageSpacingClass}>
      <div>
        <h1 className={dashboardPageTitleClass}>Settings</h1>
        <p className={dashboardPageSubtitleClass}>
          {canChangePlan
            ? "Manage your profile, appearance, subscription, and account settings"
            : "Manage your profile, appearance, and account settings"}
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className={tabGridClass}>
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className={dashboardTabsTriggerClass}
            >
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

        {canChangePlan && (
          <TabsContent
            value="subscription"
            className={dashboardSettingsTabContentClass}
          >
            <SubscriptionSettings canChangePlan={canChangePlan} />
          </TabsContent>
        )}

        {canViewAccountInfo && (
          <TabsContent value="account" className={dashboardSettingsTabContentClass}>
            <AccountInformation />
          </TabsContent>
        )}

        {canManageSystemSettings && (
          <TabsContent value="branches" className={dashboardSettingsTabContentClass}>
            <BranchesSettings />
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

