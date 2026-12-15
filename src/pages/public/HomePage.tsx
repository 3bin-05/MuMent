import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  Hash,
  Layers,
  ShieldCheck,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { usePublicChallenge } from "@/hooks/usePublicChallenge";
import { useOptionalAppAuth } from "@/providers/AuthProvider";
import { DEFAULT_REQUIRED_HASHTAGS } from "@shared/constants/programme";

export function HomePage() {
  const { data } = usePublicChallenge();
  const auth = useOptionalAppAuth();
  const isAuthenticated = auth?.isAuthenticated ?? false;
  const isAdmin = auth?.isAdmin ?? false;
  const onboardingCompleted = auth?.onboardingCompleted ?? false;
  const [copied, setCopied] = useState(false);

  const portalPath = isAdmin
    ? "/admin/dashboard"
    : onboardingCompleted
      ? "/student/dashboard"
      : "/onboarding";

  const challenge = data?.challenge;
  const hashtags = challenge?.requiredHashtags ?? [...DEFAULT_REQUIRED_HASHTAGS];
  const hashtagString = hashtags.join(" ");

  const handleCopyHashtags = async () => {
    try {
      await navigator.clipboard.writeText(hashtagString);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="bg-white">
      {/* 1. Hero */}
      <section className="border-b border-[#E7E0F0] bg-[#F9F7FD]">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="max-w-3xl">
            <Badge variant="purple" className="mb-5">
              AUDERE ’26 · µLearn SBC · Sree Buddha College of Engineering
            </Badge>
            <h1 className="font-heading text-4xl font-extrabold tracking-tight text-[#181322] sm:text-5xl lg:text-6xl">
              30 days. One goal. Show up every day.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#625B70] sm:text-lg">
              µMENT is a 30-day consistency and upskilling initiative by{" "}
              <strong className="font-semibold text-[#181322]">µLearn SBC</strong> under AUDERE ’26.
              Commit to one personal goal, complete at least one µLearn dashboard task daily, share
              your progress on LinkedIn, and submit verified daily evidence.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link to={isAuthenticated ? portalPath : "/register"}>
                  {isAuthenticated ? "Dashboard" : "Join the Challenge"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/how-it-works">Explore How It Works</Link>
              </Button>
            </div>

            <div className="mt-8 grid gap-4 border-t border-[#E7E0F0] pt-6 sm:grid-cols-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#898394]">
                  Duration
                </p>
                <p className="mt-1 font-heading text-lg font-bold tabular-nums text-[#181322]">
                  {challenge?.durationDays ?? 30} Days (IST)
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#898394]">
                  Official Schedule
                </p>
                <p className="mt-1 font-heading text-lg font-bold text-[#181322]">
                  {challenge?.activityStartDate
                    ? `${challenge.activityStartDate} to ${challenge.activityEndDate ?? ""}`
                    : "Published upon coordinator configuration"}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#898394]">
                  Consistency Standard
                </p>
                <p className="mt-1 font-heading text-lg font-bold text-[#181322]">
                  Uninterrupted daily window
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2 & 3. Introduction & Purpose */}
      <section className="border-b border-[#E7E0F0] bg-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-heading text-2xl font-bold text-[#181322] sm:text-3xl">
              Built for sustained daily habit, not last-minute sprints
            </h2>
          </div>
          <div className="space-y-4 text-sm leading-relaxed text-[#625B70] sm:text-base lg:col-span-7">
            <p>
              µMENT brings together first-year students at Sree Buddha College of Engineering to
              build measurable momentum over 30 consecutive days. Rather than treating upskilling as
              an occasional event, the programme pairs structured personal practice with daily
              engagement on the µLearn platform.
            </p>
            <p>
              Every daily update separates your personal goal progress from your µLearn dashboard
              task, ensuring clear accountability and verifiable records reviewed by the µLearn SBC
              team.
            </p>
          </div>
        </div>
      </section>

      {/* 4. How Participation Works */}
      <section className="border-b border-[#E7E0F0] bg-[#F9F7FD]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="mb-8 max-w-2xl">
            <h2 className="font-heading text-2xl font-bold text-[#181322] sm:text-3xl">
              How participation works
            </h2>
            <p className="mt-2 text-sm text-[#625B70] sm:text-base">
              Four structured stages from onboarding to verified completion.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: "01",
                title: "Register & Verify Identity",
                body: "Sign in with Google via WorkOS, provide your department, division, µ-ID, and LinkedIn profile, and acknowledge the 30-day rules.",
              },
              {
                step: "02",
                title: "Define & Approve Goal",
                body: "Submit your 30-day personal goal. Daily submissions unlock only after µLearn SBC approves your goal.",
              },
              {
                step: "03",
                title: "Act, Upskill & Post Daily",
                body: "Work on your personal goal, complete at least one µLearn task, and publish your LinkedIn update with official hashtags.",
              },
              {
                step: "04",
                title: "Submit Next Day (IST)",
                body: "Log yesterday’s work inside the next-day window (00:00 IST to midnight) for manual administrator verification.",
              },
            ].map((item) => (
              <Card key={item.step} className="bg-white">
                <CardHeader>
                  <span className="font-mono text-xs font-semibold text-[#6D28D9]">
                    STEP {item.step}
                  </span>
                  <CardTitle className="text-base">{item.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-[#625B70]">{item.body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 5, 6, 7, 8. Daily Pillars & Hashtags */}
      <section className="border-b border-[#E7E0F0] bg-white">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="font-heading text-2xl font-bold text-[#181322] sm:text-3xl">
            What every daily submission requires
          </h2>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-[#6D28D9]">
                  <Target className="h-5 w-5" aria-hidden="true" />
                  <CardTitle className="text-base">Personal Goal Commitment</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed text-[#625B70]">
                Document the concrete work you completed towards your approved 30-day goal
                (programming, AI, design, reading, fitness, or a personal project). Approved goals
                are locked against unauthorized changes.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-[#6D28D9]">
                  <Layers className="h-5 w-5" aria-hidden="true" />
                  <CardTitle className="text-base">Mandatory µLearn Dashboard Tasks</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed text-[#625B70]">
                Complete at least one task from the µLearn dashboard every day and record its exact
                title (and link when available) in a dedicated field separate from your personal goal.
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2 text-[#6D28D9]">
                  <FileCheck2 className="h-5 w-5" aria-hidden="true" />
                  <CardTitle className="text-base">LinkedIn Posting &amp; Evidence</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed text-[#625B70]">
                Share your daily progress publicly on LinkedIn and submit the post URL. You may also
                attach an optional screenshot or PDF stored privately in Cloudflare R2 for review.
              </CardContent>
            </Card>

            <Card className="border-[#DDD6FE] bg-[#F9F7FD]">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#6D28D9]">
                    <Hash className="h-5 w-5" aria-hidden="true" />
                    <CardTitle className="text-base">Required Programme Hashtags</CardTitle>
                  </div>
                  <Button variant="outline" size="sm" onClick={handleCopyHashtags}>
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-[#625B70]">
                  Include these configured programme hashtags in every daily LinkedIn update:
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {hashtags.map((tag) => (
                    <Badge key={tag} variant="purple" className="font-mono text-xs">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* 9, 10, 11, 12. Next-Day Window, Consistency, Verification & Eligibility */}
      <section className="border-b border-[#E7E0F0] bg-[#F9F7FD]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="grid gap-8 lg:grid-cols-2">
            <Card className="bg-white">
              <CardHeader>
                <div className="flex items-center gap-2 text-[#6D28D9]">
                  <Clock className="h-5 w-5" aria-hidden="true" />
                  <CardTitle>Next-Day Submission Workflow (IST)</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-[#625B70]">
                <p>
                  All programme windows use authoritative server time in{" "}
                  <strong className="text-[#181322]">Asia/Kolkata (IST)</strong>. Each day’s
                  activity is submitted the following day from{" "}
                  <strong className="text-[#181322]">00:00 IST (inclusive)</strong> until the next{" "}
                  <strong className="text-[#181322]">00:00 IST (exclusive)</strong>.
                </p>
                <div className="overflow-x-auto rounded-lg border border-[#E7E0F0]">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="border-b border-[#E7E0F0] bg-[#F9F7FD] text-[#181322]">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Activity Performed</th>
                        <th className="px-3 py-2 font-semibold">Portal Opens</th>
                        <th className="px-3 py-2 font-semibold">Portal Closes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E7E0F0]">
                      <tr>
                        <td className="px-3 py-2">Day 1 (e.g. Monday)</td>
                        <td className="px-3 py-2">Tuesday 00:00 IST</td>
                        <td className="px-3 py-2">Wednesday 00:00 IST</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2">Day 2 (e.g. Tuesday)</td>
                        <td className="px-3 py-2">Wednesday 00:00 IST</td>
                        <td className="px-3 py-2">Thursday 00:00 IST</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2">Day 30</td>
                        <td className="px-3 py-2">Day 31 00:00 IST</td>
                        <td className="px-3 py-2">Day 32 00:00 IST</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card className="bg-white">
                <CardHeader>
                  <div className="flex items-center gap-2 text-[#B91C1C]">
                    <CalendarCheck className="h-5 w-5" aria-hidden="true" />
                    <CardTitle>Strict 30-Day Consistency</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="text-sm leading-relaxed text-[#625B70]">
                  Missing even one required daily submission window breaks your uninterrupted
                  consistency streak and disqualifies you from official programme completion.
                  Historical submissions remain preserved in your profile.
                </CardContent>
              </Card>

              <Card className="bg-white">
                <CardHeader>
                  <div className="flex items-center gap-2 text-[#6D28D9]">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    <CardTitle>Manual Administrator Verification &amp; Eligibility</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-sm leading-relaxed text-[#625B70]">
                  <p>
                    Submitted updates are not automatically verified. µLearn SBC coordinators
                    inspect your activity description, µLearn task, LinkedIn post, hashtags, and
                    supporting evidence.
                  </p>
                  <p>
                    Final completion eligibility—including eligibility consideration for the IBS
                    Software office visit—requires verified completion of all 30 days under official
                    programme criteria. Registration alone does not guarantee an office visit.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* 13 & 14. FAQ Preview & About µLearn SBC */}
      <section className="border-b border-[#E7E0F0] bg-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="font-heading text-2xl font-bold text-[#181322]">Common questions</h2>
            <dl className="mt-6 space-y-5 text-sm">
              <div>
                <dt className="font-semibold text-[#181322]">
                  Can I submit today’s work before midnight tonight?
                </dt>
                <dd className="mt-1 text-[#625B70]">
                  No. Each day’s submission window opens on the following calendar day at 00:00 IST
                  so you complete the full day’s work and LinkedIn post first.
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-[#181322]">
                  Is uploading a screenshot mandatory?
                </dt>
                <dd className="mt-1 text-[#625B70]">
                  Supporting file evidence is optional. Your personal activity description, at least
                  one µLearn task, LinkedIn post URL, and required hashtags are mandatory.
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-[#181322]">
                  What if my personal goal is still pending approval?
                </dt>
                <dd className="mt-1 text-[#625B70]">
                  Daily submission forms unlock only after µLearn SBC reviews and approves your
                  personal goal.
                </dd>
              </div>
            </dl>
            <Button asChild variant="link" className="mt-5">
              <Link to="/faq">
                View all FAQs
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>

          <div className="rounded-xl border border-[#E7E0F0] bg-[#F9F7FD] p-6 sm:p-8">
            <Badge variant="purple">About the Organisers</Badge>
            <h2 className="mt-3 font-heading text-2xl font-bold text-[#181322]">
              µLearn SBC · Sree Buddha College of Engineering
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#625B70]">
              µLearn SBC is the campus chapter of the{" "}
              <strong className="text-[#181322]">µLearn Foundation</strong> at Sree Buddha College
              of Engineering. Under <strong className="text-[#181322]">AUDERE ’26</strong>, µMENT
              empowers first-year students to turn daily learning into a verifiable habit.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild variant="outline" size="sm">
                <Link to="/about">Read more about µLearn SBC</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/rules">Read full challenge rules</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* 15. Registration CTA */}
      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-xl border border-[#DDD6FE] bg-[#F3EEFC] p-6 sm:flex-row sm:items-center sm:p-10">
            <div>
              <h2 className="font-heading text-2xl font-bold text-[#181322]">
                Ready to commit to 30 days?
              </h2>
              <p className="mt-1.5 text-sm text-[#625B70]">
                Sign in with Google, complete your µLearn SBC student registration, and submit your
                personal goal for review.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to={isAuthenticated ? portalPath : "/register"}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {isAuthenticated ? "Dashboard" : "Register for µMENT"}
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
