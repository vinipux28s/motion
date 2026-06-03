import { FormEvent, useEffect, useState, useTransition } from "react";
import { ArrowRight, Mail, Users } from "lucide-react";
import { toast } from "sonner";

import { getWaitlistStats, joinWaitlist } from "../lib/waitlist";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

export function WaitlistForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subscriberCount, setSubscriberCount] = useState<number | null>(null);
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

    startTransition(async () => {
      try {
        const response = await joinWaitlist({
          email,
          name,
          source: "landing-page-hero",
        });

        setSubscriberCount(response.subscriberCount);

        toast.success(
          response.alreadyJoined
            ? "You're already enrolled in the waitlist."
            : response.confirmationEmailSent
              ? "You're on the waitlist. Check your inbox for a confirmation email."
              : "You're on the waitlist. We saved your spot, but the confirmation email could not be sent right now.",
        );

        if (!response.alreadyJoined) {
          setName("");
          setEmail("");
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Unable to join the waitlist right now.");
      }
    });
  }

  return (
    <div
      id="waitlist"
      className="scroll-mt-28 rounded-[8px] border border-border bg-card/80 p-4 shadow-2xl shadow-black/15 backdrop-blur-xl md:scroll-mt-32 md:p-8"
    >
      <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
        <div>
          <div className="mb-6 flex size-11 items-center justify-center rounded-[8px] border border-border bg-background/70">
            <Mail className="size-5 text-accent" />
          </div>
          <p className="text-sm font-medium text-accent">Early access</p>
          <h2 className="mt-3 text-3xl font-semibold leading-tight md:text-4xl">
            Get the first Motion invite wave.
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground">
            Join for launch updates, product previews, and access as the local-first workspace moves toward public release.
          </p>

          {subscriberCount !== null ? (
            <div className="mt-6 inline-flex items-center gap-2 rounded-[8px] border border-border bg-background/70 px-3 py-2 text-sm">
              <Users className="size-4 text-accent" />
              <span className="font-medium">{new Intl.NumberFormat().format(subscriberCount)}</span>
              <span className="text-muted-foreground">people joined</span>
            </div>
          ) : null}
        </div>

        <form className="rounded-[8px] border border-border bg-background/70 p-4 md:p-5" onSubmit={onSubmit}>
          <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
            <div className="space-y-2">
              <Label htmlFor="waitlist-name" className="text-sm">
                Name
              </Label>
              <Input
                id="waitlist-name"
                name="name"
                placeholder="Jane"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                className="h-10 rounded-[8px] border-border/80 bg-card focus-visible:ring-2 focus-visible:ring-accent/50"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="waitlist-email" className="text-sm">
                Email
              </Label>
              <Input
                id="waitlist-email"
                name="email"
                type="email"
                placeholder="jane@company.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
                className="h-10 rounded-[8px] border-border/80 bg-card focus-visible:ring-2 focus-visible:ring-accent/50"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button type="submit" size="lg" className="h-10 rounded-[8px] sm:min-w-44" disabled={isPending}>
              {isPending ? "Joining..." : "Join waitlist"}
              <ArrowRight className="size-4" />
            </Button>
            <p className="text-sm leading-6 text-muted-foreground">
              Product updates and access invites only.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
