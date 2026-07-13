import { LoginClient } from "./LoginClient";

type Props = {
  searchParams: Promise<{ reason?: string; registered?: string; verified?: string; reset?: string }>;
};

export default async function LoginPage({ searchParams }: Props) {
  const { reason, registered, verified, reset } = await searchParams;
  return (
    <LoginClient
      showIdleExpired={reason === "idle"}
      showRegisteredHint={registered === "1"}
      showVerifiedHint={verified === "1"}
      showResetHint={reset === "1"}
    />
  );
}
