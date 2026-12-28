import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Minus, Plus, Search, X } from "lucide-react";
import { MotionConfig } from "motion/react";
import { HomeNavbar } from "@/components/home/HomeNavbar";
import { usePublicChallenge } from "@/hooks/usePublicChallenge";
import { useOptionalAppAuth } from "@/providers/AuthProvider";
import faqChatBubblesImg from "@/assets/faq-chat-bubbles.jpg";

export const MULEARN_ACCOUNT_VIDEO_URL =
  "https://youtu.be/IwpOmzSqYao?si=9qJybN4kYAuDBkcV";

type FaqCategoryId =
  | "all"
  | "getting-started"
  | "daily-submissions"
  | "verification-progress"
  | "rewards-eligibility"
  | "technical-support";

interface FaqItem {
  id: string;
  question: string;
  searchText: string;
  answer: ReactNode;
}

interface FaqSection {
  id: Exclude<FaqCategoryId, "all">;
  title: string;
  items: FaqItem[];
}

const CATEGORIES: Array<{ id: FaqCategoryId; label: string }> = [
  { id: "all", label: "All questions" },
  { id: "getting-started", label: "Getting started" },
  { id: "daily-submissions", label: "Daily submissions" },
  { id: "verification-progress", label: "Verification & progress" },
  { id: "rewards-eligibility", label: "Rewards & eligibility" },
  { id: "technical-support", label: "Technical support" },
];

export function FaqPage() {
  const auth = useOptionalAppAuth();
  const { data } = usePublicChallenge();
  const [selectedCategory, setSelectedCategory] = useState<FaqCategoryId>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [openIds, setOpenIds] = useState<Set<string>>(
    () => new Set(["what-is-mument", "when-submit"])
  );

  const isAuthenticated = auth?.isAuthenticated ?? false;
  const isAdmin = auth?.isAdmin ?? false;
  const isMentor = auth?.isMentor ?? false;
  const onboardingCompleted = auth?.onboardingCompleted ?? false;
  const portalPath = isAdmin
    ? "/admin/dashboard"
    : isMentor
      ? "/mentor"
      : onboardingCompleted
        ? "/student/dashboard"
        : "/onboarding";

  const requiredHashtags = data?.challenge.requiredHashtags;

  const sections = useMemo<FaqSection[]>(() => {
    const hashtags = requiredHashtags ?? ["#uMENT", "#uLearnSBC", "#AUDERE26"];
    return [
      {
        id: "getting-started",
        title: "Getting started",
        items: [
          {
            id: "what-is-mument",
            question: "What is µMENT?",
            searchText: "what is mument 30-day consistency upskilling challenge audere 26 ulearn sbc",
            answer: "A 30-day consistency and upskilling challenge under AUDERE ’26 by µLearn SBC.",
          },
          {
            id: "who-can-participate",
            question: "Who can participate?",
            searchText: "who can participate eligible students sbce sree buddha college of engineering",
            answer:
              "µMENT under AUDERE ’26 is open to participating students at Sree Buddha College of Engineering as configured by µLearn SBC. You will need a Google account, an active µLearn account (µ-ID), and a LinkedIn profile to register.",
          },
          {
            id: "no-mu-id",
            question: "What if I don’t have a µ-ID?",
            searchText:
              "mu-id mu id mulearn account required mandatory must video guide create account onboarding",
            answer: (
              <div className="space-y-2.5">
                <p>
                  A <strong className="font-semibold text-[#181322]">µLearn account (µ-ID) is mandatory</strong>{" "}
                  to participate in µMENT — coordinators use it to verify your daily µLearn dashboard
                  tasks. If you do not have one yet, create your account before completing
                  registration.
                </p>
                <a
                  href={MULEARN_ACCOUNT_VIDEO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6FE] bg-[#F6F1FE] px-3 py-1.5 text-[13px] font-semibold text-[#6D28D9] transition-colors hover:bg-[#EDE4FC]"
                >
                  <span>Watch the µLearn account creation video guide</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              </div>
            ),
          },
          {
            id: "change-goal",
            question: "Can I change my personal goal?",
            searchText: "change edit revise personal goal approved locked",
            answer:
              "You can edit and resubmit your personal goal while it is pending review or if coordinators request revisions. Once approved by µLearn SBC, your 30-day goal is locked to keep the challenge consistent.",
          },
        ],
      },
      {
        id: "daily-submissions",
        title: "Daily submissions",
        items: [
          {
            id: "complete-daily",
            question: "What must I complete every day?",
            searchText: "what must complete every day personal goal ulearn task linkedin post",
            answer:
              "Every day you must make progress on your approved personal goal, complete at least one µLearn dashboard task, and publish a LinkedIn post sharing your update with the required hashtags.",
          },
          {
            id: "when-submit",
            question: "When should I submit my daily update?",
            searchText: "when submit daily update window midnight ist 00:00 23:59 next day",
            answer:
              "Submit the previous day’s activity between 00:00 and 23:59 IST on the following day.",
          },
          {
            id: "hashtags",
            question: "Which LinkedIn hashtags should I use?",
            searchText: `linkedin hashtags required tags ${hashtags.join(" ")}`,
            answer: (
              <p>
                Include all official programme hashtags in every LinkedIn post:{" "}
                <span className="font-mono text-[13px] font-semibold text-[#181322]">
                  {hashtags.join(" ")}
                </span>
                .
              </p>
            ),
          },
          {
            id: "edit-submission",
            question: "Can I edit a submitted update?",
            searchText: "edit update submitted submission window revision history",
            answer:
              "Yes. You may edit a pending submission while its original next-day submission window remains open. Revision history is preserved automatically.",
          },
        ],
      },
      {
        id: "verification-progress",
        title: "Verification & progress",
        items: [
          {
            id: "how-verified",
            question: "How are submissions verified?",
            searchText: "how submissions verified manual review coordinator ulearn sbc mu-id linkedin",
            answer:
              "µLearn SBC administrators manually review each submission, cross-checking your personal goal activity, reported µLearn dashboard task (using your µ-ID), LinkedIn post URL, and required hashtags.",
          },
          {
            id: "rejected-submission",
            question: "What happens if a submission is rejected?",
            searchText: "what happens submission rejected feedback remarks unresolved",
            answer:
              "Rejected submissions include reviewer remarks explaining what was missing or incorrect. If the original submission window is still open, you can correct and resubmit it; unresolved rejections affect final eligibility.",
          },
        ],
      },
      {
        id: "rewards-eligibility",
        title: "Rewards & eligibility",
        items: [
          {
            id: "miss-submission",
            question: "What happens if I miss a submission?",
            searchText: "miss submission missed window midnight streak broken disqualified",
            answer:
              "Submission windows close strictly at 00:00:00 IST (server time). Missing even one required window breaks your uninterrupted 30-day consistency streak and removes eligibility for official completion.",
          },
          {
            id: "ibs-visit",
            question: "How do I qualify for the IBS Software office visit?",
            searchText: "qualify ibs software office visit reward eligible completion criteria",
            answer:
              "Complete all 30 consecutive challenge days on time with manual verification from µLearn SBC and no unresolved rejections. Eligible completers are considered for the IBS Software office visit subject to official programme criteria.",
          },
        ],
      },
      {
        id: "technical-support",
        title: "Technical support",
        items: [
          {
            id: "platform-outage",
            question: "What if the platform experiences an outage?",
            searchText: "platform outage technical error upload fail deadline incident",
            answer:
              "Confirmed platform outages are logged in an auditable incident record by µLearn SBC coordinators. Optional supporting evidence uploads (max 300 KB image or PDF) never block submitting your activity, µLearn task, and LinkedIn link.",
          },
        ],
      },
    ];
  }, [requiredHashtags]);

  const visibleSections = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sections
      .filter((section) => selectedCategory === "all" || section.id === selectedCategory)
      .map((section) => {
        if (!query) return section;
        return {
          ...section,
          items: section.items.filter(
            (item) =>
              item.question.toLowerCase().includes(query) ||
              item.searchText.toLowerCase().includes(query)
          ),
        };
      })
      .filter((section) => section.items.length > 0);
  }, [searchQuery, sections, selectedCategory]);

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const hasSearch = searchQuery.trim().length > 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-white text-[#181322] antialiased">
        <HomeNavbar isAuthenticated={isAuthenticated} portalPath={portalPath} />

        <main className="flex-1">
          {/* Subtle lavender grid hero */}
          <section className="relative overflow-hidden border-b border-[#ECE8F2] bg-gradient-to-b from-[#FAF7FF] via-[#FBF9FF] to-white px-4 py-12 sm:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-70"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(221, 214, 254, 0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(221, 214, 254, 0.35) 1px, transparent 1px)",
                backgroundSize: "52px 52px",
                maskImage: "radial-gradient(ellipse at center, black 35%, transparent 80%)",
                WebkitMaskImage: "radial-gradient(ellipse at center, black 35%, transparent 80%)",
              }}
            />

            <div className="relative z-10 mx-auto max-w-2xl text-center">
              <h1 className="font-heading text-[34px] leading-[40px] font-bold tracking-[-0.035em] text-[#110D1B] sm:text-[42px] sm:leading-[48px]">
                Everything you need to know.
              </h1>
              <p className="mt-2.5 text-[14.5px] leading-[22px] text-[#4A4358] sm:text-[15.5px]">
                Find answers about the µMENT 30-day challenge, submissions and eligibility.
              </p>

              <div className="mx-auto mt-6 max-w-lg">
                <label htmlFor="faq-search" className="sr-only">
                  Search questions
                </label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#625B70]"
                  />
                  <input
                    id="faq-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search questions..."
                    className="h-11 w-full rounded-[12px] border border-[#DDD6FE] bg-white pr-10 pl-11 text-[14px] text-[#181322] shadow-[0_2px_10px_-4px_rgba(109,40,217,0.12)] placeholder:text-[#7B7489] transition-all focus:border-[#6D28D9] focus:outline-none focus:ring-3 focus:ring-[#6D28D9]/15"
                  />
                  {hasSearch && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer rounded-full p-1 text-[#625B70] hover:bg-[#F3EEFC] hover:text-[#181322]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Two-column category sidebar + accordion list */}
          <section className="mx-auto max-w-[1060px] px-4 py-10 sm:px-6 md:py-12">
            <div className="grid grid-cols-1 gap-8 md:grid-cols-[210px_1fr] md:gap-12">
              {/* Left sticky category filter */}
              <aside aria-label="FAQ categories">
                <nav className="flex gap-1.5 overflow-x-auto pb-2 md:sticky md:top-24 md:flex-col md:overflow-visible md:border-r md:border-[#ECE8F2] md:pr-6 md:pb-0">
                  {CATEGORIES.map((cat) => {
                    const isActive = selectedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`shrink-0 cursor-pointer rounded-[10px] px-3.5 py-2 text-left text-[13.5px] leading-[19px] transition-colors ${
                          isActive
                            ? "bg-[#EFE7FD] font-semibold text-[#110D1B]"
                            : "font-medium text-[#3B3448] hover:bg-[#F7F5FC] hover:text-[#110D1B]"
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </nav>
              </aside>

              {/* Right accordion sections */}
              <div className="min-w-0 space-y-9">
                {visibleSections.length === 0 ? (
                  <div className="rounded-[14px] border border-[#E7E0F0] bg-[#FAF8FE] px-6 py-10 text-center">
                    <p className="font-heading text-[16px] font-semibold text-[#110D1B]">
                      No matching questions found
                    </p>
                    <p className="mt-1 text-[13.5px] text-[#625B70]">
                      Try another search term or browse all categories.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSelectedCategory("all");
                      }}
                      className="mt-4 inline-flex cursor-pointer items-center justify-center rounded-[10px] border border-[#D3C6E6] bg-white px-4 py-2 text-[13px] font-semibold text-[#181322] hover:bg-[#F3EEFC]"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  visibleSections.map((section) => (
                    <div key={section.id}>
                      <h2 className="font-heading pb-3 text-[20px] leading-[26px] font-bold tracking-[-0.02em] text-[#110D1B]">
                        {section.title}
                      </h2>
                      <div className="divide-y divide-[#ECE8F2] border-y border-[#ECE8F2]">
                        {section.items.map((item) => {
                          const isOpen = hasSearch || openIds.has(item.id);
                          const panelId = `faq-panel-${item.id}`;
                          return (
                            <div key={item.id} className="py-4">
                              <button
                                type="button"
                                aria-expanded={isOpen}
                                aria-controls={panelId}
                                onClick={() => toggleItem(item.id)}
                                className="flex w-full cursor-pointer items-center justify-between gap-4 text-left"
                              >
                                <span className="font-heading text-[15px] leading-[22px] font-semibold text-[#110D1B]">
                                  {item.question}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className="flex h-6 w-6 shrink-0 items-center justify-center text-[#181322]"
                                >
                                  {isOpen ? (
                                    <Minus className="h-4 w-4" strokeWidth={1.8} />
                                  ) : (
                                    <Plus className="h-4 w-4" strokeWidth={1.8} />
                                  )}
                                </span>
                              </button>
                              {isOpen && (
                                <div
                                  id={panelId}
                                  className="mt-2 pr-8 text-[14px] leading-[22px] text-[#4A4358]"
                                >
                                  {item.answer}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}

                {/* Still have a question? CTA Card */}
                <div className="relative overflow-hidden rounded-[16px] border border-[#EAE2F8] bg-[#F4EEFC] px-6 py-7 sm:px-9 sm:py-8">
                  <div className="relative z-10 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
                    <div className="max-w-md">
                      <h2 className="font-heading text-[24px] leading-[30px] font-bold tracking-[-0.025em] text-[#110D1B] sm:text-[26px]">
                        Still have a question?
                      </h2>
                      <p className="mt-1.5 text-[14px] leading-[21px] text-[#4A4358]">
                        Get in touch with the µLearn SBC team for further help.
                      </p>
                      <Link
                        to="/contact"
                        className="group mt-5 inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#110D1B] px-5 py-2.5 text-[13.5px] leading-[18px] font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#6D28D9] hover:shadow-[0_10px_22px_-8px_rgba(109,40,217,0.45)] active:translate-y-0 active:scale-[0.97]"
                      >
                        <span>Contact µLearn SBC</span>
                        <span
                          aria-hidden="true"
                          className="inline-block transition-transform duration-200 group-hover:translate-x-1"
                        >
                          →
                        </span>
                      </Link>
                    </div>

                    <div className="flex w-full shrink-0 justify-center sm:w-44 sm:justify-end md:w-52">
                      <img
                        src={faqChatBubblesImg}
                        alt="3D lavender chat bubbles illustration"
                        loading="lazy"
                        decoding="async"
                        draggable={false}
                        className="h-24 w-auto object-contain mix-blend-multiply select-none sm:h-36"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>

        <footer className="border-t border-[#ECE8F2] bg-white px-4 py-6 text-center text-[12.5px] font-medium text-[#4A4358]">
          µLearn SBC · AUDERE ’26 · µLearn Foundation
        </footer>
      </div>
    </MotionConfig>
  );
}
