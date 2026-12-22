/*
 * Copyright (C) 2026 João Luiz de Castro
 *
 * Licensed under the Elastic License 2.0; see the LICENSE file.
 * SPDX-License-Identifier: Elastic-2.0
 */

import { useEffect, useMemo, useState } from "react";
import type { AppConfig } from "../shared/types";
import { AppFooter } from "./components/AppFooter";
import { ProfileHealthBanner } from "./components/ProfileHealthBanner";
import { ProfileSyncFailureBanner } from "./components/ProfileSyncFailureBanner";
import { ProfileSyncIndicator } from "./components/ProfileSyncIndicator";
import { TabHeaderFilters } from "./components/TabHeaderFilters";
import { TabHeaderSearch } from "./components/TabHeaderSearch";
import { useAppCommandBridge } from "./context/AppCommandBridge";
import { useProfileSync } from "./hooks/useProfileSync";
import { useScheduledTasksOverview } from "./hooks/useScheduledTasksOverview";
import { type TabId, useTabDefinitions } from "./hooks/useTabDefinitions";
import { useTheme } from "./hooks/useTheme";
import { useTranslation } from "./i18n";
import { CustomActionsTab } from "./tabs/CustomActionsTab";
import { PredefinedCommandsTab } from "./tabs/PredefinedCommandsTab";
import type { CustomActionCliFilter } from "./tabs/custom-actions/utils/customActionCliFilter";
import type { PredefinedCommandFilterCategory } from "./tabs/predefined-commands/predefinedCommandFilterUtils";
import { ScheduledTasksTab } from "./tabs/ScheduledTasksTab";
import { buildCliAvailableCommandOptions } from "./tabs/scheduled-tasks/utils";
import shellForgeMark from "./assets/logo/shell-forge-mark.svg";

function getApiOrThrow() {
  if (
    !window.api ||
    !window.api.config ||
    !window.api.profile ||
    !window.api.scheduledTasks
  ) {
    throw new Error("Desktop bridge unavailable");
  }
  return window.api;
}

export default function App(): JSX.Element {
  const { t } = useTranslation();
  const { requestCustomActionCreate, requestScheduledTaskCreate } = useAppCommandBridge();
  const [activeTab, setActiveTab] = useState<TabId>("predefined");
  const [config, setConfig] = useState<AppConfig | null>(null);
  const profileSync = useProfileSync({
    unknownLoadErrorMessage: t.app.unknownLoadError,
    unknownSyncErrorMessage: t.app.regenerateProfileFailed,
  });
  const scheduledTasks = useScheduledTasksOverview({
    isActive: activeTab === "scheduled",
    unknownLoadErrorMessage: t.app.unknownScheduledTasksLoadError,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [tabSearchQuery, setTabSearchQuery] = useState("");
  const [predefinedCategoryFilter, setPredefinedCategoryFilter] =
    useState<PredefinedCommandFilterCategory>("all");
  const [customActionCliFilter, setCustomActionCliFilter] =
    useState<CustomActionCliFilter>("all");
  const { setTheme, theme } = useTheme();

  const { tabDefinitions, activeTabDefinition } = useTabDefinitions(activeTab);

  const customActionCommandOptions = useMemo(() => {
    if (!config) {
      return [];
    }
    return buildCliAvailableCommandOptions(config.ui.customActions);
  }, [config]);

  const loadInitialData = async (): Promise<void> => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const appApi = getApiOrThrow();
      setConfig(await appApi.config.read());
    } catch (error) {
      const message =
        error instanceof Error ? error.message : t.app.unknownLoadError;
      setErrorMessage(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadInitialData();
  }, []);

  const saveConfig = async (nextConfig: AppConfig): Promise<void> => {
    setIsSaving(true);
    setErrorMessage(null);
    try {
      const appApi = getApiOrThrow();
      // Returns once config.json is written; $PROFILE is synced in the background.
      await appApi.config.write(nextConfig);
      setConfig(nextConfig);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : t.app.unknownSaveError;
      setErrorMessage(message);
      throw error;
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    setTabSearchQuery("");
    setPredefinedCategoryFilter("all");
    setCustomActionCliFilter("all");
  }, [activeTab]);

  const tabSearchPlaceholder =
    activeTab === "predefined"
      ? t.app.searchPredefined
      : activeTab === "custom"
        ? t.app.searchCustomActions
        : t.app.searchScheduledTasks;

  const tabHeaderAction =
    activeTab === "custom" ? (
      <button
        type="button"
        className="button button-teal"
        onClick={() => {
          setActiveTab("custom");
          requestCustomActionCreate();
        }}
      >
        {t.app.newAction}
      </button>
    ) : activeTab === "scheduled" ? (
      <button
        type="button"
        className="button button-teal"
        onClick={() => {
          setActiveTab("scheduled");
          requestScheduledTaskCreate();
        }}
      >
        {t.app.newSchedule}
      </button>
    ) : null;

  return (
    <div className="app-page">
      <div className="window-frame">
        <header className="window-header">
          <div className="brand-block">
            <img
              src={shellForgeMark}
              alt="ShellForge mark"
              className="brand-mark"
            />
            <div className="brand-copy">
              <h1 className="brand-heading">{t.app.brandTitle}</h1>
            </div>
          </div>
          <nav className="tab-row" aria-label="Main app sections">
            {tabDefinitions.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={
                  tab.id === activeTab ? "tab-button active" : "tab-button"
                }
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </header>

        <section className="tab-header">
          <div className="tab-header-top">
            <div>
              <h2>{activeTabDefinition.title}</h2>
              <p>{activeTabDefinition.description}</p>
            </div>
            <div className="tab-header-actions">
              <TabHeaderSearch
                value={tabSearchQuery}
                onChange={setTabSearchQuery}
                placeholder={tabSearchPlaceholder}
              />
              {tabHeaderAction}
            </div>
          </div>
          <TabHeaderFilters
            activeTab={activeTab}
            predefinedCategoryFilter={predefinedCategoryFilter}
            onPredefinedCategoryFilterChange={setPredefinedCategoryFilter}
            customActionCliFilter={customActionCliFilter}
            onCustomActionCliFilterChange={setCustomActionCliFilter}
          />
        </section>

        <div className="tab-content-scroll">
          {isLoading ? <div className="info-banner">{t.app.loading}</div> : null}
          {!config && !isLoading ? (
            <div className="error-banner">{t.app.failedToLoadConfig}</div>
          ) : null}
          {errorMessage ? <div className="error-banner">{errorMessage}</div> : null}
          {profileSync.syncRequestError ? (
            <div className="error-banner">{profileSync.syncRequestError}</div>
          ) : null}

          <ProfileSyncFailureBanner
            syncState={profileSync.syncState}
            isBusy={profileSync.isSyncBusy}
            onRetry={profileSync.syncNow}
          />

          {profileSync.profileStatus ? (
            <ProfileHealthBanner
              profileStatus={profileSync.profileStatus}
              isSyncing={profileSync.isSyncBusy}
              onRegenerate={profileSync.syncNow}
              onOpenFolder={async () => {
                const appApi = getApiOrThrow();
                await appApi.profile.openFolder();
              }}
            />
          ) : null}

          {config ? (
            <main className="main-content">
              {activeTab === "predefined" ? (
                <PredefinedCommandsTab
                  config={config}
                  onSave={saveConfig}
                  searchQuery={tabSearchQuery}
                  categoryFilter={predefinedCategoryFilter}
                />
              ) : null}
              {activeTab === "custom" ? (
                <CustomActionsTab
                  config={config}
                  onSave={saveConfig}
                  searchQuery={tabSearchQuery}
                  cliFilter={customActionCliFilter}
                  onCliFilterChange={setCustomActionCliFilter}
                />
              ) : null}
              {activeTab === "scheduled" ? (
                <ScheduledTasksTab
                  actionRunner={config.actionRunner}
                  customActions={config.ui.customActions}
                  scheduledTasksOverview={scheduledTasks.overview}
                  refreshScheduledTasks={scheduledTasks.refresh}
                  isLoadingScheduledTasks={scheduledTasks.isLoading}
                  scheduledTasksLoadError={scheduledTasks.loadError}
                  commandOptions={customActionCommandOptions}
                  searchQuery={tabSearchQuery}
                />
              ) : null}
            </main>
          ) : null}
        </div>

        <AppFooter setTheme={setTheme} theme={theme} />
      </div>
      <div className="status-chip-stack">
        {isSaving ? <div className="saving-chip">{t.app.saving}</div> : null}
        <ProfileSyncIndicator
          syncState={profileSync.syncState}
          isBusy={profileSync.isSyncBusy}
          onSyncNow={profileSync.syncNow}
        />
      </div>
    </div>
  );
}
