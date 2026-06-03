export type JoinWaitlistPayload = {
  email: string;
  name?: string;
  source?: string;
};

export type JoinWaitlistResponse = {
  enrollment: {
    id: string;
    email: string;
    name: string | null;
    source: string;
    status: string;
    createdAt: string;
    confirmationEmailSentAt: string | null;
  };
  alreadyJoined: boolean;
  confirmationEmailSent: boolean;
  subscriberCount: number;
};

export type WaitlistStatsResponse = {
  subscriberCount: number;
};

const apiBaseUrl = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "http://localhost:5186";

export async function joinWaitlist(payload: JoinWaitlistPayload): Promise<JoinWaitlistResponse> {
  const response = await fetch(`${apiBaseUrl}/api/waitlist`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: payload.email,
      name: payload.name?.trim() || null,
      source: payload.source ?? "landing-page",
    }),
  });

  if (!response.ok) {
    const data = (await safeJson(response)) as {
      errors?: Record<string, string[]>;
    } | null;

    const message = data?.errors
      ? Object.values(data.errors).flat().join(" ")
      : "Unable to join the waitlist right now.";

    throw new Error(message);
  }

  return (await response.json()) as JoinWaitlistResponse;
}

export async function getWaitlistStats(): Promise<WaitlistStatsResponse> {
  const response = await fetch(`${apiBaseUrl}/api/waitlist/stats`);

  if (!response.ok) {
    throw new Error("Unable to load waitlist stats right now.");
  }

  return (await response.json()) as WaitlistStatsResponse;
}

async function safeJson(response: Response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}
