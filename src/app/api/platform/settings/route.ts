import { NextRequest, NextResponse } from "next/server";

import { requirePlatformAdmin } from "@/lib/tenant";

import { hasPlatformPermission } from "@/lib/auth";

import { PlatformPermission } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import { getPlatformSettings, clearPlatformSettingsCache } from "@/lib/platform-settings";

import { getEnabledRegistrationModes } from "@/lib/registration-modes";



export async function GET() {

  try {

    const ctx = await requirePlatformAdmin();

    if (

      !hasPlatformPermission(

        ctx.session.user.platformPermissions,

        PlatformPermission.MANAGE_PLATFORM_SETTINGS

      )

    ) {

      return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    }



    const settings = await getPlatformSettings();

    return NextResponse.json(settings);

  } catch (error) {

    const status = error instanceof Error && "status" in error ? (error as { status: number }).status : 500;

    return NextResponse.json(

      { error: error instanceof Error ? error.message : "Error" },

      { status }

    );

  }

}



export async function PUT(request: NextRequest) {

  try {

    const ctx = await requirePlatformAdmin();

    if (

      !hasPlatformPermission(

        ctx.session.user.platformPermissions,

        PlatformPermission.MANAGE_PLATFORM_SETTINGS

      )

    ) {

      return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    }



    const body = await request.json();



    const draft = {

      registrationOpen: Boolean(body.registrationOpen),

      allowFreeTierRegistration: Boolean(body.allowFreeTierRegistration),

      allowFreeTrialRegistration: Boolean(body.allowFreeTrialRegistration),

      allowPayBeforeAccessRegistration: Boolean(

        body.allowPayBeforeAccessRegistration

      ),

    };



    if (

      draft.registrationOpen &&

      getEnabledRegistrationModes(draft).length === 0

    ) {

      return NextResponse.json(

        { error: "Enable at least one registration option" },

        { status: 400 }

      );

    }



    const updated = await prisma.platformSettings.upsert({

      where: { id: "platform" },

      create: { id: "platform", ...body },

      update: {

        registrationOpen: body.registrationOpen,

        allowFreeTierRegistration: body.allowFreeTierRegistration,

        allowFreeTrialRegistration: body.allowFreeTrialRegistration,

        allowPayBeforeAccessRegistration: body.allowPayBeforeAccessRegistration,

        trialDays: body.trialDays,

        freeTierMaxUsers: body.freeTierMaxUsers,

        freeTierMaxProducts: body.freeTierMaxProducts,

        freeTierMaxEmployees: body.freeTierMaxEmployees,

        freeTierAllowExports: body.freeTierAllowExports,

        freeTierAllowReports: body.freeTierAllowReports,

        freeTierAllowInstallments: body.freeTierAllowInstallments,

        freeTierAllowAuditLogs: body.freeTierAllowAuditLogs,

        platformName: body.platformName,

        supportEmail: body.supportEmail,

        currency: body.currency,

      },

    });



    clearPlatformSettingsCache();



    return NextResponse.json(updated);

  } catch (error) {

    const status = error instanceof Error && "status" in error ? (error as { status: number }).status : 500;

    return NextResponse.json(

      { error: error instanceof Error ? error.message : "Error" },

      { status }

    );

  }

}


