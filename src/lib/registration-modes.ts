export const REGISTRATION_MODE_VALUES = [
  "FREE_TIER",
  "FREE_TRIAL",
  "PAY_BEFORE_ACCESS",
] as const;

export type RegistrationModeValue = (typeof REGISTRATION_MODE_VALUES)[number];

export const REGISTRATION_MODE_ORDER: RegistrationModeValue[] = [
  ...REGISTRATION_MODE_VALUES,
];

export const REGISTRATION_MODE_META: Record<
  RegistrationModeValue,
  { title: string; description: string }
> = {
  FREE_TIER: {
    title: "Free tier",
    description: "Start with limited features at no cost",
  },
  FREE_TRIAL: {
    title: "Free trial",
    description: "Try full access for a limited time, then subscribe",
  },
  PAY_BEFORE_ACCESS: {
    title: "Subscribe now",
    description: "Choose a plan and pay to get started immediately",
  },
};

export function isRegistrationModeValue(
  value: string
): value is RegistrationModeValue {
  return REGISTRATION_MODE_VALUES.includes(value as RegistrationModeValue);
}

export function sortRegistrationModes(
  modes: string[]
): RegistrationModeValue[] {
  return REGISTRATION_MODE_ORDER.filter((mode) => modes.includes(mode));
}

export function getEnabledRegistrationModes(settings: {
  allowFreeTierRegistration?: boolean;
  allowFreeTrialRegistration?: boolean;
  allowPayBeforeAccessRegistration?: boolean;
}): RegistrationModeValue[] {
  const modes: RegistrationModeValue[] = [];
  if (settings.allowFreeTierRegistration) {
    modes.push("FREE_TIER");
  }
  if (settings.allowFreeTrialRegistration) {
    modes.push("FREE_TRIAL");
  }
  if (settings.allowPayBeforeAccessRegistration) {
    modes.push("PAY_BEFORE_ACCESS");
  }
  return modes;
}

export function resolveRegistrationChoice(
  settings: {
    allowFreeTierRegistration?: boolean;
    allowFreeTrialRegistration?: boolean;
    allowPayBeforeAccessRegistration?: boolean;
  },
  choice?: string | null
): RegistrationModeValue {
  const enabled = getEnabledRegistrationModes(settings);

  if (enabled.length === 0) {
    throw new Error("No registration options are currently available");
  }

  if (choice && isRegistrationModeValue(choice)) {
    if (!enabled.includes(choice)) {
      throw new Error("Selected registration option is not available");
    }
    return choice;
  }

  if (enabled.length === 1) {
    return enabled[0];
  }

  throw new Error("Please select how you would like to register");
}
