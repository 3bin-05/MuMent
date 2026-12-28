import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { usePublicChallenge } from "@/hooks/usePublicChallenge";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <Badge variant="purple">About µMENT</Badge>
      <h1 className="mt-3 font-heading text-3xl font-bold text-[#181322] sm:text-4xl">
        Consistency and upskilling under AUDERE ’26
      </h1>
      <p className="mt-4 text-base leading-relaxed text-[#625B70]">
        µMENT is an initiative led by <strong className="text-[#181322]">µLearn SBC</strong>, the
        official campus chapter of the <strong className="text-[#181322]">µLearn Foundation</strong>{" "}
        at <strong className="text-[#181322]">Sree Buddha College of Engineering</strong>,
        introduced as part of <strong className="text-[#181322]">AUDERE ’26</strong>.
      </p>

      <div className="mt-10 grid gap-6 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Why µMENT exists</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-[#625B70]">
            First-year engineering students often begin with high motivation but lack a structured
            accountability loop. µMENT turns 30 consecutive days into a transparent commitment: one
            personal goal, one µLearn dashboard task, and one public LinkedIn reflection every day.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Role of µLearn SBC</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-[#625B70]">
            µLearn SBC coordinators review student goals before the challenge begins, verify daily
            submissions against reported µ-IDs and LinkedIn updates, and compile the final verified
            list of eligible participants.
          </CardContent>
        </Card>
      </div>

      <div className="mt-10 rounded-xl border border-[#E7E0F0] bg-[#F9F7FD] p-6">
        <h2 className="font-heading text-lg font-semibold text-[#181322]">
          Official Branding &amp; Integrity
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#625B70]">
          Official programme dates, eligible departments, and institutional contact details are
          published directly from the verified µLearn SBC configuration without fabricated claims or
          automated verification shortcuts.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button asChild size="sm">
            <Link to="/how-it-works">Explore How It Works</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/rules">Read Challenge Rules</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function HowItWorksPage() {
  const steps = [
    "Register for µMENT through Google Sign-In (Firebase Authentication).",
    "Provide personal details (department, division), your LinkedIn profile URL, and your µ-ID.",
    "Define your personal 30-day goal and expected outcome.",
    "Await personal goal approval from the µLearn SBC review team.",
    "Perform meaningful work towards your personal goal every day.",
    "Complete at least one task from the µLearn dashboard every day.",
    "Publish your corresponding daily update on LinkedIn.",
    "Include all required official programme hashtags in your LinkedIn post.",
    "Submit yesterday’s activity during the next-day submission window (00:00 IST to next 00:00 IST).",
    "Receive manual verification and feedback from µLearn SBC administrators.",
    "Maintain uninterrupted consistency across all 30 challenge days (Day 30 submits on Day 31).",
    "View your verified completion eligibility and final programme result.",
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <Badge variant="purple">Participation Workflow</Badge>
      <h1 className="mt-3 font-heading text-3xl font-bold text-[#181322] sm:text-4xl">
        12 steps from registration to completion
      </h1>
      <p className="mt-3 text-base text-[#625B70]">
        Every step is enforced on the server in <code className="text-xs">Asia/Kolkata</code> (IST)
        to guarantee fairness across all participants.
      </p>

      <ol className="mt-8 space-y-3">
        {steps.map((text, idx) => (
          <li
            key={text}
            className="flex items-start gap-4 rounded-xl border border-[#E7E0F0] bg-white p-4"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#F3EEFC] font-mono text-xs font-bold text-[#6D28D9]">
              {String(idx + 1).padStart(2, "0")}
            </span>
            <p className="pt-0.5 text-sm leading-relaxed text-[#181322]">{text}</p>
          </li>
        ))}
      </ol>

      <div className="mt-8 flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/register">
            Start Registration
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/rules">Review Strict Consistency Rules</Link>
        </Button>
      </div>
    </div>
  );
}

export function RulesPage() {
  const { data } = usePublicChallenge();
  const hashtags = data?.challenge.requiredHashtags ?? ["#uMENT", "#uLearnSBC", "#AUDERE26"];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <Badge variant="purple">Challenge Rules &amp; Eligibility</Badge>
      <h1 className="mt-3 font-heading text-3xl font-bold text-[#181322] sm:text-4xl">
        Rules you must acknowledge before registering
      </h1>

      <div className="mt-6 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
          <div>
            <h2 className="font-heading text-base font-semibold text-[#B91C1C]">
              Zero missed-day tolerance for official completion
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#7F1D1D]">
              Missing even one required daily submission window breaks your uninterrupted 30-day
              consistency streak and makes you ineligible for successful programme completion under
              the AUDERE ’26 rules. Your past submissions remain visible in your profile, but lost
              official eligibility is not automatically restored.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-8 space-y-5">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">1. Approved Personal Goal Prerequisite</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-[#625B70]">
            You must define a 30-day personal goal and receive approval from µLearn SBC before
            daily submissions unlock. Approved goals cannot be silently modified.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">2. Separate µLearn Task Requirement</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-[#625B70]">
            Every daily update must include at least one completed µLearn dashboard task in its
            dedicated field, separate from your personal goal activity description.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">3. LinkedIn Update &amp; Hashtags</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-[#625B70]">
            You must publish a corresponding LinkedIn update containing the official hashtags (
            <span className="font-mono text-[#181322]">{hashtags.join(", ")}</span>) and submit the
            valid LinkedIn post URL.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">4. Authoritative Next-Day IST Windows</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-[#625B70]">
            Day <em>N</em> activity is submitted on Day <em>N + 1</em> from 00:00:00 IST (inclusive)
            to 00:00:00 IST the following day (exclusive). Day 30 activity is submitted on Day 31.
            Browser clock changes have zero effect.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">5. Verification &amp; Final Eligibility</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-[#625B70]">
            All 30 required submissions must be manually verified by µLearn SBC administrators.
            Unresolved rejected submissions prevent final completion eligibility. Completing µMENT
            qualifies you for eligibility evaluation per official programme criteria, including the
            IBS Software office visit list; registration alone does not guarantee an office visit.
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function FaqPage() {
  const items = [
    {
      q: "Who is eligible to participate in µMENT?",
      a: "µMENT under AUDERE ’26 is designed for participating students at Sree Buddha College of Engineering as configured by µLearn SBC.",
    },
    {
      q: "Why do I need both a µ-ID and a LinkedIn profile URL during onboarding?",
      a: "Administrators use your µ-ID to cross-check reported µLearn tasks and your LinkedIn profile URL to inspect your daily social updates.",
    },
    {
      q: "What happens if I miss a submission window by 5 minutes after midnight IST?",
      a: "Submission windows close strictly at 00:00:00 IST (exclusive) using server time. The missed day breaks your consistency streak and makes you ineligible for official completion.",
    },
    {
      q: "What if the platform itself has a verified outage near midnight?",
      a: "Confirmed platform outages are logged in an auditable incident record by µLearn SBC coordinators. No general late-submission bypass exists.",
    },
    {
      q: "Can I edit my submission after submitting?",
      a: "You may edit a pending submission while its original next-day submission window remains open. Revision history is preserved.",
    },
    {
      q: "If my optional image upload fails, will I miss the deadline?",
      a: "No. Supporting evidence files are optional. If upload storage is temporarily unavailable, you can still submit your activity, µLearn task, LinkedIn link, and hashtags.",
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <Badge variant="purple">Frequently Asked Questions</Badge>
      <h1 className="mt-3 font-heading text-3xl font-bold text-[#181322] sm:text-4xl">
        Answers for µMENT participants
      </h1>
      <div className="mt-8 divide-y divide-[#E7E0F0] rounded-xl border border-[#E7E0F0] bg-white">
        {items.map((item) => (
          <div key={item.q} className="p-5 sm:p-6">
            <h2 className="font-heading text-base font-semibold text-[#181322]">{item.q}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#625B70]">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <Badge variant="purple">Privacy &amp; Data Handling</Badge>
      <h1 className="mt-3 font-heading text-3xl font-bold text-[#181322] sm:text-4xl">
        How µMENT protects participant records
      </h1>
      <div className="mt-6 space-y-4 text-sm leading-relaxed text-[#625B70]">
        <p>
          µMENT collects only the details required to administer AUDERE ’26: your Google
          verified name and email via Firebase Authentication, academic department and division,
          µ-ID, LinkedIn profile URL, personal goal, daily activity submissions, and optional
          supporting evidence.
        </p>
        <p>
          Student profiles in Cloud Firestore and supporting evidence stored privately in
          Cloudinary (authenticated delivery) are accessible only to the owning participant and
          authorized µLearn SBC administrators. Public leaderboards or public student profiles are
          not exposed.
        </p>
        <p>
          Authentication tokens and database credentials are never stored in unencrypted public
          bundles. Supporting evidence retention follows the policy approved by µLearn SBC
          (proposed 90 days post-programme completion).
        </p>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:py-16">
      <Badge variant="purple">Participation Terms</Badge>
      <h1 className="mt-3 font-heading text-3xl font-bold text-[#181322] sm:text-4xl">
        Programme participation terms
      </h1>
      <div className="mt-6 space-y-4 text-sm leading-relaxed text-[#625B70]">
        <p>
          By registering for µMENT, you agree to submit authentic daily progress towards your
          approved personal goal, complete genuine µLearn dashboard tasks, and publish accurate
          LinkedIn updates with required hashtags.
        </p>
        <p>
          Plagiarized descriptions, reused LinkedIn posts, or misrepresented task completions may
          result in rejection and disqualification by µLearn SBC administrators.
        </p>
        <p>
          All submission deadlines are governed by server timestamps in Asia/Kolkata (IST).
        </p>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { data } = usePublicChallenge();
  const contactEmail = data?.challenge.config.officialContactEmail;

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:py-16">
      <Badge variant="purple">Official Contact</Badge>
      <h1 className="mt-3 font-heading text-3xl font-bold text-[#181322] sm:text-4xl">
        µLearn SBC Programme Desk
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-[#625B70]">
        For questions about AUDERE ’26 registration, goal reviews, or verification remarks, reach out
        to the µLearn SBC coordinators at Sree Buddha College of Engineering.
      </p>
      <Card className="mt-6">
        <CardContent className="p-6 text-sm text-[#625B70]">
          <p>
            <strong className="text-[#181322]">Organisation:</strong> µLearn SBC (Sree Buddha
            College of Engineering)
          </p>
          <p className="mt-2">
            <strong className="text-[#181322]">Official Email:</strong>{" "}
            {contactEmail ? (
              <a href={`mailto:${contactEmail}`} className="text-[#6D28D9] underline">
                {contactEmail}
              </a>
            ) : (
              "Configured by µLearn SBC coordinators prior to launch"
            )}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export function StatusPage() {
  const { data, isError, isLoading, refetch } = useQuery({
    queryKey: ["public", "health"],
    queryFn: () =>
      apiFetch<{
        status: string;
        services: Record<string, string>;
        serverTimeIso: string;
      }>("/api/health"),
    retry: false,
  });

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:py-16">
      <Badge variant="purple">Platform Availability</Badge>
      <h1 className="mt-3 font-heading text-3xl font-bold text-[#181322] sm:text-4xl">
        µMENT Service Status
      </h1>
      <p className="mt-2 text-sm text-[#625B70]">
        Public website pages remain statically available even during backend maintenance or
        temporary provider outages.
      </p>

      <Card className="mt-6">
        <CardContent className="p-6">
          {isLoading ? (
            <p className="text-sm text-[#625B70]">Checking platform health...</p>
          ) : isError || !data ? (
            <div className="flex items-start gap-3 text-[#B45309]">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">API / Database status degraded or unreachable</p>
                <p className="mt-1 text-sm text-[#625B70]">
                  Protected student and admin operations may be temporarily paused. Public
                  documentation remains accessible.
                </p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
                  Re-check status
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#15803D]">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <span className="font-semibold">
                  System status: {data.status.toUpperCase()}
                </span>
              </div>
              <dl className="grid gap-3 border-t border-[#E7E0F0] pt-4 text-sm sm:grid-cols-2">
                {Object.entries(data.services).map(([k, v]) => (
                  <div key={k} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F9F7FD] px-3 py-2">
                    <dt className="capitalize text-[#625B70]">{k}</dt>
                    <dd className="font-medium text-[#181322]">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs text-[#898394]">Server timestamp: {data.serverTimeIso}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center">
      <Badge variant="purple">404</Badge>
      <h1 className="mt-3 font-heading text-3xl font-bold text-[#181322]">Page not found</h1>
      <p className="mt-2 text-sm text-[#625B70]">
        The µMENT page you requested does not exist or has moved.
      </p>
      <Button asChild className="mt-6">
        <Link to="/">Return to µMENT Home</Link>
      </Button>
    </div>
  );
}
