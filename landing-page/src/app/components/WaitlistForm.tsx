import { FormEvent, useEffect, useState, useTransition } from "react";

import { getWaitlistStats, joinWaitlist } from "../lib/waitlist";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

type Status =
  | { kind: "idle" }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string };

export function WaitlistForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subscriberCount, setSubscriberCount] = useState<number | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;

    getWaitlistStats()
      .then((response) => {
        if (!cancelled) {
          setSubscriberCount(response.subscriberCount);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSubscriberCount(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus({ kind: "idle" });

    startTransition(async () => {
      try {
        const response = await joinWaitlist({
          email,
          name,
          source: "landing-page-hero",
        });

        setSubscriberCount(response.subscriberCount);

        setStatus({
          kind: "success",
          message: response.alreadyJoined
            ? "You're already enrolled in the waitlist."
            : response.confirmationEmailSent
              ? "You're on the waitlist. Check your inbox for a confirmation email."
              : "You're on the waitlist. We saved your spot, but the confirmation email could not be sent right now.",
        });

        if (!response.alreadyJoined) {
          setName("");
          setEmail("");
        }
      } catch (error) {
        setStatus({
          kind: "error",
          message: error instanceof Error ? error.message : "Unable to join the waitlist right now.",
        });
      }
    });
  }

  return (
    <div id="waitlist" className="scroll-mt-28 mx-auto mt-10 max-w-2xl rounded-2xl border border-border bg-card/80 p-6 text-left shadow-lg shadow-black/5 backdrop-blur-sm md:scroll-mt-32">
      <div className="mb-6">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-accent">Waitlist</p>
        <h3 className="mt-3 text-2xl font-semibold tracking-tight">Get early access to Motion</h3>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Join the list for launch updates, product previews, and the first invite wave.
        </p>
        {subscriberCount !== null ? (
          <p className="mt-3 text-sm font-medium text-foreground">
            {new Intl.NumberFormat().format(subscriberCount)} people already joined.
          </p>
        ) : null}
      </div>

      <form className="space-y-4" onSubmit={onSubmit}>
        <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
          <div className="space-y-2">
            <Label htmlFor="waitlist-name">Name</Label>
            <Input
              id="waitlist-name"
              name="name"
              placeholder="Jane"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="waitlist-email">Email</Label>
            <Input
              id="waitlist-email"
              name="email"
              type="email"
              placeholder="jane@company.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button type="submit" size="lg" className="sm:min-w-44" disabled={isPending}>
            {isPending ? "Joining..." : "Join waitlist"}
          </Button>
          <p className="text-sm text-muted-foreground">
            We only email for product updates and access invites.
          </p>
        </div>

        {status.kind !== "idle" ? (
          <div
            className={
              status.kind === "success"
                ? "rounded-xl border border-emerald-500/20 bg-emerald-500/8 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300"
                : "rounded-xl border border-destructive/20 bg-destructive/8 px-4 py-3 text-sm text-destructive"
            }
          >
            {status.message}
          </div>
        ) : null}
      </form>
    </div>
  );
}
