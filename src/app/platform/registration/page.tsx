"use client";



import { useEffect, useState } from "react";

import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import { Label } from "@/components/ui/label";

import { Checkbox } from "@/components/ui/checkbox";

import {

  Card,

  CardContent,

  CardDescription,

  CardHeader,

  CardTitle,

} from "@/components/ui/card";

import { toast } from "sonner";

import { PlatformPageHeader } from "../components/PlatformPageHeader";

import { PlatformSettingsSkeleton } from "../components/PlatformSkeletons";

import type { PlatformSettingsData } from "@/lib/platform-settings";

import { getEnabledRegistrationModes } from "@/lib/registration-modes";



const REGISTRATION_OPTIONS = [

  {

    key: "allowFreeTierRegistration" as const,

    mode: "FREE_TIER",

    label: "Free tier",

    description: "Users can sign up with limited features at no cost",

  },

  {

    key: "allowFreeTrialRegistration" as const,

    mode: "FREE_TRIAL",

    label: "Free trial",

    description: "Users get full plan access for a trial period, then pay",

  },

  {

    key: "allowPayBeforeAccessRegistration" as const,

    mode: "PAY_BEFORE_ACCESS",

    label: "Pay before access",

    description: "Users choose a plan and pay before using the app",

  },

] as const;



export default function PlatformRegistrationPage() {

  const [settings, setSettings] = useState<PlatformSettingsData | null>(null);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);



  useEffect(() => {

    fetch("/api/platform/settings")

      .then((r) => r.json())

      .then(setSettings)

      .catch(console.error)

      .finally(() => setLoading(false));

  }, []);



  const save = async () => {

    if (!settings) return;



    if (

      settings.registrationOpen &&

      getEnabledRegistrationModes(settings).length === 0

    ) {

      toast.error("Enable at least one registration option");

      return;

    }



    setSaving(true);

    try {

      const res = await fetch("/api/platform/settings", {

        method: "PUT",

        headers: { "Content-Type": "application/json" },

        body: JSON.stringify(settings),

      });

      if (!res.ok) {

        const data = await res.json();

        throw new Error(data.error || "Save failed");

      }

      toast.success("Registration settings saved");

    } catch (error) {

      toast.error(

        error instanceof Error ? error.message : "Failed to save settings"

      );

    } finally {

      setSaving(false);

    }

  };



  return (

    <div className="space-y-6">

      <PlatformPageHeader

        title="Registration & limits"

        description="Enable one or more sign-up options. Users pick their path on the public registration page."

      >

        <Button onClick={save} disabled={saving || loading || !settings}>

          {saving ? (

            <>

              <Loader2 className="mr-2 h-4 w-4 animate-spin" />

              Saving…

            </>

          ) : (

            "Save changes"

          )}

        </Button>

      </PlatformPageHeader>



      {loading && !settings ? (

        <PlatformSettingsSkeleton />

      ) : settings ? (

        <>

          <Card>

            <CardHeader>

              <CardTitle>Registration options</CardTitle>

              <CardDescription>

                Select which paths new tenants can choose at sign-up. You can

                enable multiple options at once.

              </CardDescription>

            </CardHeader>

            <CardContent className="space-y-4">

              <div className="flex items-center gap-2">

                <Checkbox

                  id="registrationOpen"

                  checked={settings.registrationOpen}

                  onCheckedChange={(v) =>

                    setSettings({ ...settings, registrationOpen: Boolean(v) })

                  }

                />

                <Label htmlFor="registrationOpen">Registration open</Label>

              </div>



              <div className="space-y-3">

                <Label>Available sign-up options</Label>

                {REGISTRATION_OPTIONS.map((option) => (

                  <div

                    key={option.key}

                    className="flex items-start gap-3 rounded-lg border p-3"

                  >

                    <Checkbox

                      id={option.key}

                      checked={settings[option.key]}

                      onCheckedChange={(v) =>

                        setSettings({ ...settings, [option.key]: Boolean(v) })

                      }

                    />

                    <div className="space-y-1">

                      <Label htmlFor={option.key}>{option.label}</Label>

                      <p className="text-sm text-muted-foreground">

                        {option.description}

                      </p>

                    </div>

                  </div>

                ))}

              </div>



              {settings.allowFreeTrialRegistration && (

                <div className="space-y-2">

                  <Label htmlFor="trialDays">Trial length (days)</Label>

                  <Input

                    id="trialDays"

                    type="number"

                    min={1}

                    className="max-w-xs"

                    value={settings.trialDays}

                    onChange={(e) =>

                      setSettings({

                        ...settings,

                        trialDays: Number(e.target.value),

                      })

                    }

                  />

                </div>

              )}



              <div className="space-y-2">

                <Label htmlFor="platformName">Platform name</Label>

                <Input

                  id="platformName"

                  value={settings.platformName}

                  onChange={(e) =>

                    setSettings({ ...settings, platformName: e.target.value })

                  }

                />

              </div>

            </CardContent>

          </Card>



          <Card>

            <CardHeader>

              <CardTitle>Free tier restrictions</CardTitle>

              <CardDescription>

                Applied when a user chooses the free tier option at sign-up.

              </CardDescription>

            </CardHeader>

            <CardContent className="grid gap-4 sm:grid-cols-2">

              <div className="space-y-2">

                <Label>Max users</Label>

                <Input

                  type="number"

                  value={settings.freeTierMaxUsers}

                  onChange={(e) =>

                    setSettings({

                      ...settings,

                      freeTierMaxUsers: Number(e.target.value),

                    })

                  }

                />

              </div>

              <div className="space-y-2">

                <Label>Max products</Label>

                <Input

                  type="number"

                  value={settings.freeTierMaxProducts}

                  onChange={(e) =>

                    setSettings({

                      ...settings,

                      freeTierMaxProducts: Number(e.target.value),

                    })

                  }

                />

              </div>

              <div className="space-y-2">

                <Label>Max employees</Label>

                <Input

                  type="number"

                  value={settings.freeTierMaxEmployees}

                  onChange={(e) =>

                    setSettings({

                      ...settings,

                      freeTierMaxEmployees: Number(e.target.value),

                    })

                  }

                />

              </div>

              <div className="space-y-3 sm:col-span-2">

                {(

                  [

                    ["freeTierAllowExports", "Allow exports"],

                    ["freeTierAllowReports", "Allow reports"],

                    ["freeTierAllowInstallments", "Allow installments"],

                    ["freeTierAllowAuditLogs", "Allow audit logs"],

                  ] as const

                ).map(([key, label]) => (

                  <div key={key} className="flex items-center gap-2">

                    <Checkbox

                      id={key}

                      checked={settings[key]}

                      onCheckedChange={(v) =>

                        setSettings({ ...settings, [key]: Boolean(v) })

                      }

                    />

                    <Label htmlFor={key}>{label}</Label>

                  </div>

                ))}

              </div>

            </CardContent>

          </Card>

        </>

      ) : null}

    </div>

  );

}


