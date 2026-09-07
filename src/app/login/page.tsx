import { LoginClient } from "./LoginClient";

type Props = {
  searchParams: Promise<{
    reason?: string;
    registered?: string;
    verified?: string;
    emailChanged?: string;
    accountDeleted?: string;
    organizationClosed?: string;
    reset?: string;
  }>;
};

export default async function LoginPage({ searchParams }: Props) {
  const {
    reason,
    registered,
    verified,
    emailChanged,
    accountDeleted,
    organizationClosed,
    reset,
  } = await searchParams;
  return (
    <LoginClient
      showIdleExpired={reason === "idle"}
      showRegisteredHint={registered === "1"}
      showVerifiedHint={verified === "1"}
      showEmailChangedHint={emailChanged === "1"}
      showAccountDeletedHint={accountDeleted === "1"}
      showOrganizationClosedHint={organizationClosed === "1"}
      showResetHint={reset === "1"}
    />
  );
}
