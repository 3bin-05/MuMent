import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { toast } from "sonner";
import { z } from "zod";
import { Check, ChevronLeft, Lock, Upload } from "lucide-react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { OnboardingIllustrationStage } from "@/components/onboarding/OnboardingIllustrationStage";
import { OnboardingProgressBar } from "@/components/onboarding/OnboardingProgressBar";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { useAppAuth } from "@/providers/AuthProvider";
import { uploadMediaToCloudinary } from "@/services/cloudinary.service";
import { optimizeImageForUpload } from "@/services/imageOptimization";
import { completeStudentOnboarding } from "@/services/user.service";
import { autoAssignMentorAfterOnboarding } from "@/services/mentor.service";
import {
  DEFAULT_ELIGIBLE_DEPARTMENTS,
  DEFAULT_ELIGIBLE_DIVISIONS,
  DEFAULT_ELIGIBLE_SEMESTERS,
  getAcademicYearForSemester,
} from "@shared/constants/programme";
import type { AppUser } from "@shared/types/domain";
import {
  contactNumberSchema,
  isValidLinkedInProfileUrl,
  muIdSchema,
  normalizeEmail,
  normalizeMuId,
} from "@shared/validation/schemas";

const emailSchema = z.string().trim().email("Enter a valid email address.");

const OFFICIAL_PROGRAMME_RULES = [
  "The challenge lasts 30 days in Asia/Kolkata (IST) time.",
  "Daily activity towards my approved personal goal is mandatory.",
  "At least one µLearn dashboard task is mandatory every day.",
  "Publishing a LinkedIn update with required hashtags is mandatory.",
  "Activities are submitted during the next-day window (00:00 IST to midnight).",
  "Missing even one submission window breaks consistency and official eligibility.",
  "µLearn SBC administrators manually verify all submitted activities.",
] as const;

type StepCopyEntry = {
  introTitle: [string, string?];
  introDesc: string;
  cardTitle: string;
  cardDesc: string;
};

const STEP_1_COPY: StepCopyEntry = {
  introTitle: ["Your journey", "starts here."],
  introDesc: "Complete your profile to begin the 30-day challenge.",
  cardTitle: "Personal & academic details",
  cardDesc: "Confirm your details to complete your AUDERE ’26 profile.",
};

const STEP_COPY: Record<number, StepCopyEntry> = {
  1: STEP_1_COPY,
  2: {
    introTitle: ["Stay connected."],
    introDesc: "Link your µLearn identity and contact details.",
    cardTitle: "Identity & contact",
    cardDesc:
      "These details help µLearn SBC verify your participation and share programme updates.",
  },
  3: {
    introTitle: ["Make it yours."],
    introDesc: "Add a photo to personalize your µMENT profile.",
    cardTitle: "Profile picture",
    cardDesc: "Keep your Google picture or upload a custom photo.",
  },
  4: {
    introTitle: ["Commit to your goal."],
    introDesc: "One final step before your 30-day journey begins.",
    cardTitle: "Programme rules",
    cardDesc: "Review and accept the 30-day strict consistency requirements.",
  },
};

const FIELD_INPUT_CLASS =
  "h-10 rounded-[10px] border-[#D3C6E6] bg-white px-3.5 text-[14px] text-[#181322] placeholder:text-[#898394] transition-all duration-150 focus-visible:border-[#6D28D9] focus-visible:ring-3 focus-visible:ring-[#6D28D9]/15 focus-visible:ring-offset-0 xl:h-11";

const REG_DRAFT_STORAGE_KEY = "ument_registration_draft_v1";

interface RegistrationDraft {
  step: number;
  email: string;
  fullName: string;
  department: string;
  semester: string;
  division: string;
  academicYear: string;
  muId: string;
  linkedinUrl: string;
  contactNumber: string;
  useOAuthAvatar: boolean;
  pendingAvatarDataUrl: string | null;
  pendingAvatarName: string | null;
  rulesAcknowledged: boolean;
  pendingSubmitAfterAuth: boolean;
}

function loadRegistrationDraft(): RegistrationDraft | null {
  try {
    const raw = window.sessionStorage.getItem(REG_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as RegistrationDraft;
  } catch {
    return null;
  }
}

function saveRegistrationDraft(draft: RegistrationDraft): void {
  try {
    window.sessionStorage.setItem(REG_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function clearRegistrationDraft(): void {
  try {
    window.sessionStorage.removeItem(REG_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(new Error("Could not read selected image."));
    reader.readAsDataURL(file);
  });
}

function dataUrlToFile(dataUrl: string, filename: string): File {
  const [header = "data:image/webp;base64", base64 = ""] = dataUrl.split(",");
  const mimeMatch = header.match(/data:([^;]+)/);
  const mimeType = mimeMatch?.[1] || "image/webp";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mimeType });
}

export function OnboardingPage() {
  const { isAuthenticated, isLoading, isAdmin, onboardingCompleted } = useAppAuth();

  if (!isLoading && isAuthenticated) {
    if (isAdmin) {
      clearRegistrationDraft();
      return <Navigate to="/admin/dashboard" replace />;
    }
    if (onboardingCompleted) {
      clearRegistrationDraft();
      return <Navigate to="/student/dashboard" replace />;
    }
  }

  return <RegistrationSteps />;
}

function RegistrationSteps() {
  const {
    user,
    challenge,
    isAuthenticated,
    isLoading,
    authError,
    firebaseReady,
    signUp,
    signOut,
    refreshSession,
    getAccessToken,
  } = useAppAuth();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  const initialDraft = useRef<RegistrationDraft | null>(loadRegistrationDraft()).current;
  const shouldHydrateDraft = Boolean(
    initialDraft && (!isAuthenticated || initialDraft.pendingSubmitAfterAuth),
  );

  const [step, setStep] = useState<number>(
    shouldHydrateDraft && initialDraft ? Math.min(4, Math.max(1, initialDraft.step)) : 1,
  );
  const [email, setEmail] = useState<string>(
    shouldHydrateDraft && initialDraft?.email
      ? initialDraft.email
      : user?.email ?? "",
  );
  const [fullName, setFullName] = useState<string>(
    shouldHydrateDraft && initialDraft?.fullName
      ? initialDraft.fullName
      : user?.fullName ?? "",
  );
  const [department, setDepartment] = useState<string>(
    shouldHydrateDraft && initialDraft ? initialDraft.department : "",
  );
  const [semester, setSemester] = useState<string>(() => {
    const candidate = shouldHydrateDraft && initialDraft?.semester ? initialDraft.semester : "";
    return (DEFAULT_ELIGIBLE_SEMESTERS as readonly string[]).includes(candidate) ? candidate : "";
  });
  const [division, setDivision] = useState<string>(() => {
    const candidate = shouldHydrateDraft && initialDraft?.division ? initialDraft.division : "";
    return (DEFAULT_ELIGIBLE_DIVISIONS as readonly string[]).includes(candidate) ? candidate : "";
  });
  const academicYear = getAcademicYearForSemester(semester);
  const [muId, setMuId] = useState<string>(
    shouldHydrateDraft && initialDraft ? initialDraft.muId : "",
  );
  const [linkedinUrl, setLinkedinUrl] = useState<string>(
    shouldHydrateDraft && initialDraft ? initialDraft.linkedinUrl : "",
  );
  const [contactNumber, setContactNumber] = useState<string>(
    shouldHydrateDraft && initialDraft ? initialDraft.contactNumber : "",
  );

  const [useOAuthAvatar, setUseOAuthAvatar] = useState<boolean>(
    shouldHydrateDraft && initialDraft ? initialDraft.useOAuthAvatar : true,
  );
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [pendingAvatarDataUrl, setPendingAvatarDataUrl] = useState<string | null>(
    shouldHydrateDraft && initialDraft ? initialDraft.pendingAvatarDataUrl : null,
  );
  const [pendingAvatarName, setPendingAvatarName] = useState<string | null>(
    shouldHydrateDraft && initialDraft ? initialDraft.pendingAvatarName : null,
  );
  const [avatarPreview, setAvatarPreview] = useState<string | null>(
    shouldHydrateDraft && initialDraft && !initialDraft.useOAuthAvatar
      ? initialDraft.pendingAvatarDataUrl
      : user?.avatarUrl ?? null,
  );
  const [avatarEvidenceId, setAvatarEvidenceId] = useState<string | null>(null);
  const [avatarSecureUrl, setAvatarSecureUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [rulesAcknowledged, setRulesAcknowledged] = useState<boolean>(
    shouldHydrateDraft && initialDraft ? initialDraft.rulesAcknowledged : false,
  );
  const [pendingSubmitAfterAuth, setPendingSubmitAfterAuth] = useState<boolean>(
    shouldHydrateDraft && initialDraft ? initialDraft.pendingSubmitAfterAuth : false,
  );
  const [checkingStep, setCheckingStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const submitInFlightRef = useRef(false);

  const isEmailVerified = Boolean(isAuthenticated && user?.email);
  const effectiveEmail = isEmailVerified && !email.trim() ? user?.email ?? "" : email;
  const emailMismatch = Boolean(
    isEmailVerified &&
    user?.email &&
    email.trim() &&
    normalizeEmail(user.email) !== normalizeEmail(email),
  );

  useEffect(() => {
    if (isAuthenticated && user?.email && !email.trim()) {
      setEmail(user.email);
    }
    if (isAuthenticated && user?.fullName && !fullName.trim()) {
      setFullName(user.fullName);
    }
    if (isAuthenticated && user?.avatarUrl && useOAuthAvatar && !avatarPreview) {
      setAvatarPreview(user.avatarUrl);
    }
  }, [
    avatarPreview,
    email,
    fullName,
    isAuthenticated,
    useOAuthAvatar,
    user?.avatarUrl,
    user?.email,
    user?.fullName,
  ]);

  // Persist entered form progress in sessionStorage (debounced to avoid blocking typing)
  useEffect(() => {
    if (!isAuthenticated || pendingSubmitAfterAuth || emailMismatch) {
      const timerId = window.setTimeout(() => {
        saveRegistrationDraft({
          step,
          email,
          fullName,
          department,
          semester,
          division,
          academicYear,
          muId,
          linkedinUrl,
          contactNumber,
          useOAuthAvatar,
          pendingAvatarDataUrl,
          pendingAvatarName,
          rulesAcknowledged,
          pendingSubmitAfterAuth,
        });
      }, 250);
      return () => window.clearTimeout(timerId);
    }
  }, [
    academicYear,
    contactNumber,
    department,
    division,
    email,
    emailMismatch,
    fullName,
    isAuthenticated,
    linkedinUrl,
    muId,
    pendingAvatarDataUrl,
    pendingAvatarName,
    pendingSubmitAfterAuth,
    rulesAcknowledged,
    semester,
    step,
    useOAuthAvatar,
  ]);

  const departments = challenge?.config.eligibleDepartments ?? [...DEFAULT_ELIGIBLE_DEPARTMENTS];
  const semesters = [...DEFAULT_ELIGIBLE_SEMESTERS];
  const divisions = [...DEFAULT_ELIGIBLE_DIVISIONS];

  const isEmailValid = emailSchema.safeParse(effectiveEmail).success;
  const isMuIdValid = muId.trim().length > 0 && muIdSchema.safeParse(muId).success;
  const isLinkedInValid = linkedinUrl.trim().length > 0 && isValidLinkedInProfileUrl(linkedinUrl);
  const isContactValid =
    contactNumber.trim().length > 0 && contactNumberSchema.safeParse(contactNumber).success;

  const isStep1Valid =
    isEmailValid &&
    fullName.trim().length >= 2 &&
    Boolean(department) &&
    Boolean(semester) &&
    Boolean(division);
  const isStep2Valid = isMuIdValid && isLinkedInValid && isContactValid;
  const canCompleteRegistration =
    isStep1Valid &&
    isStep2Valid &&
    rulesAcknowledged &&
    !submitting &&
    !pendingSubmitAfterAuth &&
    !uploadingAvatar;

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploadingAvatar(true);
    try {
      const optimized = await optimizeImageForUpload(file, "profile_avatar");
      const dataUrl = await readFileAsDataUrl(optimized);
      setUseOAuthAvatar(false);
      setPendingAvatarFile(optimized);
      setPendingAvatarDataUrl(dataUrl);
      setPendingAvatarName(optimized.name);
      setAvatarPreview(dataUrl || URL.createObjectURL(optimized));

      const db = getFirestoreDb();
      if (isAuthenticated && db && user?.id) {
        const uploaded = await uploadMediaToCloudinary({
          db,
          uid: user.id,
          getIdToken: getAccessToken,
          file: optimized,
          purpose: "profile_avatar",
        });
        setAvatarEvidenceId(uploaded.evidenceId);
        setAvatarSecureUrl(uploaded.secureUrl);
        if (uploaded.secureUrl) {
          setAvatarPreview(uploaded.secureUrl);
        }
        toast.success("Profile picture uploaded to Cloudinary.");
      } else {
        setAvatarEvidenceId(null);
        setAvatarSecureUrl(null);
        toast.success("Profile picture prepared for upload.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not process profile picture.");
    } finally {
      setUploadingAvatar(false);
      e.target.value = "";
    }
  };

  const validateStep1 = (): boolean => {
    const errs: Record<string, string> = {};
    if (!isEmailVerified) {
      const emailCheck = emailSchema.safeParse(email);
      if (!emailCheck.success) {
        errs.email = emailCheck.error.issues[0]?.message ?? "Enter a valid email address.";
      }
    }
    if (fullName.trim().length < 2) errs.fullName = "Enter your full name.";
    if (!department) errs.department = "Select your department.";
    if (!semester) errs.semester = "Select your class / semester.";
    if (!division) errs.division = "Select your division.";
    setFieldErrors(errs);
    const firstErr =
      errs.email ?? errs.fullName ?? errs.department ?? errs.semester ?? errs.division ?? null;
    if (firstErr) {
      setErrorMsg(firstErr);
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    const errs: Record<string, string> = {};
    const muCheck = muIdSchema.safeParse(muId);
    if (!muCheck.success) {
      errs.muId = muCheck.error.issues[0]?.message ?? "Invalid µ-ID.";
    }
    if (!isValidLinkedInProfileUrl(linkedinUrl)) {
      errs.linkedinUrl =
        "Enter a genuine LinkedIn profile URL (e.g. https://www.linkedin.com/in/your-actual-handle).";
    }
    const contactCheck = contactNumberSchema.safeParse(contactNumber);
    if (!contactCheck.success) {
      errs.contactNumber =
        contactCheck.error.issues[0]?.message ?? "Enter a valid phone or WhatsApp number.";
    }
    setFieldErrors(errs);
    const firstErr = errs.muId ?? errs.linkedinUrl ?? errs.contactNumber ?? null;
    if (firstErr) {
      setErrorMsg(firstErr);
      return false;
    }
    return true;
  };

  const performFinalSubmit = useCallback(
    async (activeUser: AppUser) => {
      if (submitInFlightRef.current) return;
      const db = getFirestoreDb();
      if (!db) {
        setErrorMsg("Registration database is unavailable right now. Please try again.");
        return;
      }

      if (email.trim() && normalizeEmail(activeUser.email) !== normalizeEmail(email)) {
        setErrorMsg(
          `Signed in as ${activeUser.email}, which does not match your entered email (${email.trim()}). Switch Google accounts or update your email on Step 1.`,
        );
        return;
      }

      submitInFlightRef.current = true;
      setSubmitting(true);
      setErrorMsg(null);
      try {
        let finalEvidenceId = avatarEvidenceId;
        let finalSecureUrl = avatarSecureUrl;

        if (!useOAuthAvatar && !finalSecureUrl && (pendingAvatarFile || pendingAvatarDataUrl)) {
          const fileToUpload =
            pendingAvatarFile ??
            dataUrlToFile(pendingAvatarDataUrl!, pendingAvatarName || "avatar.webp");
          const uploaded = await uploadMediaToCloudinary({
            db,
            uid: activeUser.id,
            getIdToken: getAccessToken,
            file: fileToUpload,
            purpose: "profile_avatar",
          });
          finalEvidenceId = uploaded.evidenceId;
          finalSecureUrl = uploaded.secureUrl;
          setAvatarEvidenceId(uploaded.evidenceId);
          setAvatarSecureUrl(uploaded.secureUrl);
        }

        await completeStudentOnboarding({
          db,
          uid: activeUser.id,
          email: activeUser.email,
          currentPhotoUrl: activeUser.avatarUrl,
          avatarUrlOverride: finalSecureUrl,
          input: {
            fullName: fullName.trim(),
            department,
            semester,
            division,
            academicYear: academicYear.trim(),
            muId: muId.trim(),
            linkedinUrl: linkedinUrl.trim(),
            contactNumber: contactNumber.trim(),
            avatarEvidenceId: finalEvidenceId,
            useOAuthAvatar,
            rulesAcknowledged: true,
          },
        });
        clearRegistrationDraft();
        // Best-effort concurrency-safe least-loaded mentor assignment (falls back to admin queue if no mentors active)
        void autoAssignMentorAfterOnboarding(getAccessToken).catch(() => {});
        await refreshSession();
        toast.success("Registration completed! Now set your 30-day personal goal.");
        navigate("/student/goal", { replace: true });
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Unable to complete registration. Review your details.",
        );
      } finally {
        submitInFlightRef.current = false;
        setSubmitting(false);
      }
    },
    [
      academicYear,
      avatarEvidenceId,
      avatarSecureUrl,
      contactNumber,
      department,
      division,
      email,
      fullName,
      getAccessToken,
      linkedinUrl,
      muId,
      navigate,
      pendingAvatarDataUrl,
      pendingAvatarFile,
      pendingAvatarName,
      refreshSession,
      semester,
      useOAuthAvatar,
    ],
  );

  // Resume submission automatically after Google Sign-In finishes (popup or redirect)
  useEffect(() => {
    if (!pendingSubmitAfterAuth || isLoading) return;

    if (authError) {
      setPendingSubmitAfterAuth(false);
      setErrorMsg(authError);
      return;
    }

    if (isAuthenticated && user) {
      setPendingSubmitAfterAuth(false);
      void performFinalSubmit(user);
    }
  }, [authError, isAuthenticated, isLoading, pendingSubmitAfterAuth, performFinalSubmit, user]);

  const handleNextStep = async () => {
    setErrorMsg(null);
    if (step === 1 && !validateStep1()) return;

    if (step === 2) {
      if (!validateStep2()) return;
      const db = getFirestoreDb();
      if (isAuthenticated && db && user?.id) {
        setCheckingStep(true);
        try {
          const muSnap = await getDoc(doc(db, "muIdRegistry", normalizeMuId(muId)));
          if (muSnap.exists() && muSnap.data()?.uid !== user.id) {
            const msg = "This µ-ID is already registered to another participant.";
            setFieldErrors((prev) => ({ ...prev, muId: msg }));
            setErrorMsg(msg);
            return;
          }
        } catch {
          // Uniqueness is also strictly enforced by Firestore transaction on submission
        } finally {
          setCheckingStep(false);
        }
      }
    }

    setFieldErrors({});
    setStep((s) => Math.min(4, s + 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 4) {
      await handleNextStep();
      return;
    }
    if (submitting || submitInFlightRef.current) return;
    if (!validateStep1() || !validateStep2()) return;
    if (!rulesAcknowledged) {
      setErrorMsg("You must acknowledge all programme rules to complete registration.");
      return;
    }

    if (!isAuthenticated || !user) {
      if (!firebaseReady) {
        setErrorMsg(
          "Google authentication is unavailable because Firebase configuration is incomplete.",
        );
        return;
      }
      setErrorMsg(null);
      const nextDraft: RegistrationDraft = {
        step: 4,
        email,
        fullName,
        department,
        semester,
        division,
        academicYear,
        muId,
        linkedinUrl,
        contactNumber,
        useOAuthAvatar,
        pendingAvatarDataUrl,
        pendingAvatarName,
        rulesAcknowledged: true,
        pendingSubmitAfterAuth: true,
      };
      saveRegistrationDraft(nextDraft);
      setPendingSubmitAfterAuth(true);
      await signUp();
      return;
    }

    await performFinalSubmit(user);
  };

  return (
    <RegistrationLayout
      step={step}
      rulesAcknowledged={rulesAcknowledged}
      disabled={submitting || pendingSubmitAfterAuth || checkingStep}
      onBack={(targetStep) => {
        setErrorMsg(null);
        setFieldErrors({});
        setStep(targetStep);
      }}
    >
      {errorMsg && (
        <div
          role="alert"
          className="mt-5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] leading-[19px] text-[#B91C1C]"
        >
          <p>{errorMsg}</p>
          {emailMismatch && user?.email && (
            <div className="mt-2.5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setPendingSubmitAfterAuth(false);
                  setErrorMsg(null);
                  void signOut();
                }}
                className="cursor-pointer rounded-md border border-[#FCA5A5] bg-white px-2.5 py-1 text-xs font-semibold text-[#991B1B] transition-colors hover:bg-[#FEF2F2]"
              >
                Switch Google account
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail(user.email);
                  clearFieldError("email");
                  setErrorMsg(null);
                }}
                className="cursor-pointer text-xs font-semibold text-[#6D28D9] hover:underline"
              >
                Use {user.email}
              </button>
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-3.5 flex flex-1 flex-col justify-between xl:mt-5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`step-fields-${step}`}
            initial={prefersReducedMotion ? false : { opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, x: -14 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-2.5 xl:space-y-3.5"
          >
            {step === 1 && (
              <>
                <div className="space-y-1">
                  <Label
                    htmlFor="onb-email"
                    className="text-[13px] font-semibold text-[#181322]"
                  >
                    {isEmailVerified ? "Verified email" : "Email"}
                  </Label>
                  {isEmailVerified ? (
                    <div className="relative">
                      <Input
                        id="onb-email"
                        value={user?.email ?? ""}
                        disabled
                        readOnly
                        className="h-10 rounded-[10px] border-[#E7E0F0] bg-[#F4F3F7] pr-10 text-[14px] text-[#4A4358] disabled:opacity-100 xl:h-11"
                      />
                      <Lock
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[#625B70]"
                      />
                    </div>
                  ) : (
                    <>
                      <div className="relative">
                        <Input
                          id="onb-email"
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            clearFieldError("email");
                          }}
                          placeholder="student@gmail.com"
                          required
                          className={`${FIELD_INPUT_CLASS} ${isEmailValid ? "pr-10" : ""}`}
                        />
                        {isEmailValid && !fieldErrors.email && (
                          <motion.span
                            initial={prefersReducedMotion ? false : { scale: 0.5, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.18 }}
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[#6D28D9]"
                          >
                            <Check className="h-4 w-4" />
                          </motion.span>
                        )}
                      </div>
                      {fieldErrors.email && (
                        <p className="text-xs text-[#B91C1C]">{fieldErrors.email}</p>
                      )}
                    </>
                  )}
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="onb-name"
                    className="text-[13px] font-semibold text-[#181322]"
                  >
                    Full name
                  </Label>
                  <Input
                    id="onb-name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearFieldError("fullName");
                    }}
                    placeholder="Enter your full name"
                    required
                    className={FIELD_INPUT_CLASS}
                  />
                  {fieldErrors.fullName && (
                    <p className="text-xs text-[#B91C1C]">{fieldErrors.fullName}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="onb-department" className="text-[13px] font-semibold text-[#181322]">
                    Department
                  </Label>
                  <Select
                    value={department}
                    onValueChange={(val) => {
                      setDepartment(val);
                      clearFieldError("department");
                    }}
                  >
                    <SelectTrigger
                      id="onb-department"
                      aria-label="Department"
                      className="h-10 w-full rounded-[10px] border-[#D3C6E6] bg-white px-3.5 text-[14px] text-[#181322] focus:border-[#6D28D9] focus:ring-3 focus:ring-[#6D28D9]/15 focus:ring-offset-0 xl:h-11"
                    >
                      <SelectValue placeholder="Select department" />
                    </SelectTrigger>
                    <SelectContent>
                      {departments.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldErrors.department && (
                    <p className="text-xs text-[#B91C1C]">{fieldErrors.department}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="onb-semester" className="text-[13px] font-semibold text-[#181322]">
                      Class / Semester
                    </Label>
                    <Select
                      value={semester}
                      onValueChange={(val) => {
                        setSemester(val);
                        clearFieldError("semester");
                      }}
                    >
                      <SelectTrigger
                        id="onb-semester"
                        aria-label="Class / Semester"
                        className="h-10 w-full rounded-[10px] border-[#D3C6E6] bg-white px-3.5 text-[14px] text-[#181322] focus:border-[#6D28D9] focus:ring-3 focus:ring-[#6D28D9]/15 focus:ring-offset-0 xl:h-11"
                      >
                        <SelectValue placeholder="Select semester" />
                      </SelectTrigger>
                      <SelectContent>
                        {semesters.map((sem) => (
                          <SelectItem key={sem} value={sem}>
                            {sem}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {fieldErrors.semester && (
                      <p className="text-xs text-[#B91C1C]">{fieldErrors.semester}</p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="onb-division" className="text-[13px] font-semibold text-[#181322]">
                      Division
                    </Label>
                    <Select
                      value={division}
                      onValueChange={(val) => {
                        setDivision(val);
                        clearFieldError("division");
                      }}
                    >
                      <SelectTrigger
                        id="onb-division"
                        aria-label="Division"
                        className="h-10 w-full rounded-[10px] border-[#D3C6E6] bg-white px-3.5 text-[14px] text-[#181322] focus:border-[#6D28D9] focus:ring-3 focus:ring-[#6D28D9]/15 focus:ring-offset-0 xl:h-11"
                      >
                        <SelectValue placeholder="Select division" />
                      </SelectTrigger>
                      <SelectContent>
                        {divisions.map((div) => (
                          <SelectItem key={div} value={div}>
                            {div}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {fieldErrors.division && (
                      <p className="text-xs text-[#B91C1C]">{fieldErrors.division}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="onb-year"
                    className="text-[13px] font-semibold text-[#181322]"
                  >
                    Academic year
                  </Label>
                  <Input
                    id="onb-year"
                    value={academicYear}
                    readOnly
                    aria-readonly="true"
                    placeholder="Auto-selected from Class / Semester"
                    className="h-10 cursor-default rounded-[10px] border-[#E7E0F0] bg-[#F9F7FD] px-3.5 text-[14px] text-[#4A4358] placeholder:text-[#898394] focus-visible:border-[#D3C6E6] focus-visible:ring-0 focus-visible:ring-offset-0 xl:h-11"
                  />
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="onb-muid"
                    className="text-[13px] font-semibold text-[#181322]"
                  >
                    µ-ID (required)
                  </Label>
                  <div className="relative">
                    <Input
                      id="onb-muid"
                      value={muId}
                      onChange={(e) => {
                        setMuId(e.target.value);
                        clearFieldError("muId");
                      }}
                      placeholder="e.g. aarav@mulearn"
                      required
                      className={`${FIELD_INPUT_CLASS} ${isMuIdValid ? "pr-10" : ""}`}
                    />
                    {isMuIdValid && !fieldErrors.muId && (
                      <motion.span
                        initial={prefersReducedMotion ? false : { scale: 0.5, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: 0.18 }}
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[#6D28D9]"
                      >
                        <Check className="h-4 w-4" />
                      </motion.span>
                    )}
                  </div>
                  {fieldErrors.muId && (
                    <p className="text-xs text-[#B91C1C]">{fieldErrors.muId}</p>
                  )}
                  <p className="text-[12px] leading-[18px] text-[#625B70]">
                    Must end with{" "}
                    <code className="rounded bg-[#F3EEFC] px-1 py-0.5 font-mono text-[#6D28D9]">
                      @mulearn
                    </code>{" "}
                    and match your active µLearn dashboard identity. Each µ-ID belongs to one
                    participant.
                    <br />
                    Don’t have a µ-ID yet?{" "}
                    <a
                      href="https://youtu.be/IwpOmzSqYao?si=9qJybN4kYAuDBkcV"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#6D28D9] transition-colors hover:text-[#5B21B6] hover:underline"
                    >
                      Create a µLearn account by following this video guide ↗
                    </a>
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="onb-linkedin"
                    className="text-[13px] font-semibold text-[#181322]"
                  >
                    LinkedIn profile URL (required)
                  </Label>
                  <div className="relative">
                    <Input
                      id="onb-linkedin"
                      type="url"
                      value={linkedinUrl}
                      onChange={(e) => {
                        setLinkedinUrl(e.target.value);
                        clearFieldError("linkedinUrl");
                      }}
                      placeholder="https://www.linkedin.com/in/your-handle"
                      required
                      className={`${FIELD_INPUT_CLASS} ${isLinkedInValid ? "pr-10" : ""}`}
                    />
                    {isLinkedInValid && !fieldErrors.linkedinUrl && (
                      <motion.span
                        initial={prefersReducedMotion ? false : { scale: 0.5, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: 0.18 }}
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[#6D28D9]"
                      >
                        <Check className="h-4 w-4" />
                      </motion.span>
                    )}
                  </div>
                  {fieldErrors.linkedinUrl && (
                    <p className="text-xs text-[#B91C1C]">{fieldErrors.linkedinUrl}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="onb-contact"
                    className="text-[13px] font-semibold text-[#181322]"
                  >
                    Phone / WhatsApp number (required)
                  </Label>
                  <div className="relative">
                    <Input
                      id="onb-contact"
                      type="tel"
                      value={contactNumber}
                      onChange={(e) => {
                        setContactNumber(e.target.value);
                        clearFieldError("contactNumber");
                      }}
                      placeholder="+91 98765 43210"
                      required
                      className={`${FIELD_INPUT_CLASS} ${isContactValid ? "pr-10" : ""}`}
                    />
                    {isContactValid && !fieldErrors.contactNumber && (
                      <motion.span
                        initial={prefersReducedMotion ? false : { scale: 0.5, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: 0.18 }}
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[#6D28D9]"
                      >
                        <Check className="h-4 w-4" />
                      </motion.span>
                    )}
                  </div>
                  {fieldErrors.contactNumber && (
                    <p className="text-xs text-[#B91C1C]">{fieldErrors.contactNumber}</p>
                  )}
                  <p className="text-[12px] leading-[18px] text-[#625B70]">
                    Visible only to µLearn SBC coordinators for communication and
                    verification.
                  </p>
                </div>
              </>
            )}

            {step === 3 && (
              <div className="flex flex-col items-center justify-center rounded-[16px] border border-[#E7E0F0] bg-[#F7F5FC] px-6 py-6 xl:py-9">
                <Avatar className="h-20 w-20 border-2 border-white shadow-[0_12px_24px_-10px_rgba(109,40,217,0.28)] xl:h-24 xl:w-24">
                  {avatarPreview ? (
                    <AvatarImage src={avatarPreview} alt={fullName || "Preview"} />
                  ) : null}
                  <AvatarFallback className="bg-[#E9DDFF] text-xl font-semibold text-[#5B21B6]">
                    {getInitials(fullName)}
                  </AvatarFallback>
                </Avatar>

                <p className="mt-3.5 text-[13px] leading-[18px] font-medium text-[#4A4358] xl:mt-4">
                  Current profile photo
                </p>

                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-3 xl:mt-4">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[#D3C6E6] bg-white px-5 py-2.5 text-[14px] font-semibold text-[#181322] shadow-xs transition-all duration-150 hover:border-[#8B5CF6] hover:bg-[#FAF7FE] active:scale-[0.985]">
                    <Upload className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
                    <span>
                      {uploadingAvatar ? "Compressing & uploading..." : "Upload custom photo"}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      disabled={uploadingAvatar}
                      onChange={handleAvatarFile}
                    />
                  </label>

                  {!useOAuthAvatar && (user?.avatarUrl || avatarPreview) && (
                    <button
                      type="button"
                      onClick={() => {
                        setUseOAuthAvatar(true);
                        setPendingAvatarFile(null);
                        setPendingAvatarDataUrl(null);
                        setPendingAvatarName(null);
                        setAvatarEvidenceId(null);
                        setAvatarSecureUrl(null);
                        setAvatarPreview(user?.avatarUrl ?? null);
                      }}
                      className="cursor-pointer rounded-[10px] px-3 py-2 text-[13px] font-semibold text-[#6D28D9] transition-colors hover:bg-[#EDE9FE]"
                    >
                      {user?.avatarUrl ? "Use Google photo" : "Remove custom photo"}
                    </button>
                  )}
                </div>

                <p className="mt-3.5 text-center text-[12px] leading-[18px] text-[#625B70] xl:mt-4">
                  Optional. Images are automatically optimized to WebP (max 500 KB).
                </p>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-3 xl:space-y-4">
                <ul className="space-y-1.5 rounded-[16px] border border-[#E7E0F0] bg-[#F6F2FC] p-4 text-[13px] leading-[18px] text-[#181322] xl:space-y-2.5 xl:p-5 xl:text-[13.5px] xl:leading-[20px]">
                  {OFFICIAL_PROGRAMME_RULES.map((rule, idx) => (
                    <motion.li
                      key={rule}
                      initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.22, delay: idx * 0.04 }}
                      className="flex items-start gap-2.5"
                    >
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]"
                        aria-hidden="true"
                      />
                      <span>{rule}</span>
                    </motion.li>
                  ))}
                </ul>

                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-[12px] border px-4 py-2.5 text-[13px] leading-[18px] transition-colors xl:py-3 xl:text-[13.5px] xl:leading-[20px] ${rulesAcknowledged
                      ? "border-[#8B5CF6] bg-[#FAF7FE]"
                      : "border-[#E7E0F0] bg-white hover:border-[#D3C6E6]"
                    }`}
                >
                  <Checkbox
                    checked={rulesAcknowledged}
                    onCheckedChange={(v) => {
                      setRulesAcknowledged(v === true);
                      if (v === true) setErrorMsg(null);
                    }}
                    className="mt-0.5"
                  />
                  <span className="text-[#181322]">
                    I understand and accept all µMENT AUDERE ’26 rules and strict 30-day
                    consistency criteria.
                  </span>
                </label>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Step Action Footer */}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#E7E0F0] pt-4 xl:mt-6 xl:pt-5">
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setFieldErrors({});
              setStep((s) => Math.max(1, s - 1));
            }}
            disabled={step === 1 || submitting || pendingSubmitAfterAuth || checkingStep}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-[#E7E0F0] bg-white px-4 text-[14px] font-medium text-[#181322] transition-all duration-150 hover:border-[#D3C6E6] hover:bg-[#FAF7FE] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] disabled:cursor-not-allowed disabled:border-[#EFEBF5] disabled:bg-[#F7F6FA] disabled:text-[#A49EB0] sm:px-5 xl:h-11"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back</span>
          </button>

          {step < 4 ? (
            <button
              type="button"
              disabled={checkingStep || uploadingAvatar}
              onClick={() => void handleNextStep()}
              className="group inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#0B0B0D] px-5 text-[14px] font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#1F1A2C] hover:shadow-[0_10px_22px_-10px_rgba(11,11,13,0.45)] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60 sm:px-6 xl:h-11"
            >
              <span>{checkingStep ? "Checking..." : "Continue"}</span>
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-150 group-hover:translate-x-0.5"
              >
                →
              </span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canCompleteRegistration}
              className="group inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#0B0B0D] px-4 text-[13.5px] font-semibold text-white transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#1F1A2C] hover:shadow-[0_10px_22px_-10px_rgba(11,11,13,0.45)] active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:translate-y-0 disabled:bg-[#C1BEC8] disabled:text-white disabled:shadow-none sm:px-6 sm:text-[14px] xl:h-11"
            >
              <span>
                {pendingSubmitAfterAuth
                  ? "Connecting Google account..."
                  : submitting
                    ? "Completing registration..."
                    : "Complete registration"}
              </span>
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-150 group-hover:translate-x-0.5"
              >
                →
              </span>
            </button>
          )}
        </div>
      </form>
    </RegistrationLayout>
  );
}

function RegistrationLayout({
  step,
  rulesAcknowledged = false,
  disabled,
  onBack,
  children,
}: {
  step: number;
  rulesAcknowledged?: boolean;
  disabled?: boolean;
  onBack?: (step: number) => void;
  children: React.ReactNode;
}) {
  const copy = STEP_COPY[step] ?? STEP_1_COPY;
  const prefersReducedMotion = useReducedMotion();

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-screen flex-col overflow-x-clip bg-white text-[#181322] antialiased lg:h-dvh lg:overflow-hidden">
        {/* Top Bar: Left Brand + Right Dynamic Step Indicator */}
        <header className="relative z-20 flex h-14 shrink-0 items-center justify-between px-5 sm:h-16 sm:px-10 lg:h-[64px] lg:px-[64px]">
          <Link
            to="/"
            aria-label="µMENT"
            className="font-heading inline-flex items-center rounded text-[22px] leading-[28px] font-bold tracking-[-0.02em] text-[#110D1B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D28D9] sm:text-[24px]"
          >
            <span className="text-[#6D28D9]">µ</span>
            <span>MENT</span>
          </Link>

          <p
            aria-live="polite"
            className="text-[13.5px] leading-[20px] font-medium text-[#181322] sm:text-[14px]"
          >
            Step {step} of 4
          </p>
        </header>

        {/* Two-Column Single-Viewport Registration Shell (~38% Left Intro + Full-Bleed Image / ~62% Right Form Card) */}
        <main className="relative z-10 grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[38fr_62fr]">
          {/* Left Section: Full-height illustration backdrop with upper-left intro copy */}
          <section
            aria-label={`Registration step ${step} introduction`}
            className="order-2 flex min-h-0 flex-col justify-between lg:relative lg:order-1 lg:h-full lg:overflow-hidden"
          >
            {/* Desktop intro copy floating over the crisp white top portion of the illustration */}
            <div className="relative z-10 hidden px-6 pt-3 lg:block lg:pt-6 lg:pr-8 lg:pl-[64px] xl:pt-10">
              <p className="text-[13px] leading-[18px] font-bold tracking-[-0.005em] text-[#181322]">
                AUDERE ’26 • µLearn SBC
              </p>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`intro-${step}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                >
                  <h2 className="font-heading mt-2.5 text-[32px] leading-[36px] font-bold tracking-[-0.03em] text-[#110D1B] xl:mt-3.5 xl:text-[40px] xl:leading-[44px]">
                    {copy.introTitle[0]}
                    {copy.introTitle[1] && (
                      <>
                        <br />
                        {copy.introTitle[1]}
                      </>
                    )}
                  </h2>
                  <p className="mt-2.5 max-w-[300px] text-[14.5px] leading-[21px] text-[#4A4358] xl:mt-3.5 xl:text-[15px] xl:leading-[22px]">
                    {copy.introDesc}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Full-bleed bottom-anchored portrait artwork (single DOM instance across breakpoints) */}
            <div className="mx-auto aspect-[2/2.6] w-full max-w-[320px] px-4 pb-6 lg:absolute lg:inset-0 lg:z-0 lg:aspect-auto lg:h-full lg:max-w-none lg:px-0 lg:pb-0">
              <OnboardingIllustrationStage step={step} rulesAcknowledged={rulesAcknowledged} />
            </div>
          </section>

          {/* Right Section: Borderless open form fitted cleanly within viewport, thin purple scroll if needed */}
          <section
            aria-label="Onboarding registration form"
            className="order-1 flex min-h-0 flex-col scroll-smooth ument-thin-scroll px-5 pt-2 pb-6 sm:px-8 lg:order-2 lg:h-full lg:overflow-y-auto lg:px-10 lg:py-4 xl:px-14 xl:py-6"
          >
            {/* Compact Mobile / Tablet Intro above the Form */}
            <div className="mx-auto mb-4 w-full max-w-[680px] lg:hidden">
              <p className="text-[12px] leading-[16px] font-bold tracking-[-0.005em] text-[#181322]">
                AUDERE ’26 • µLearn SBC
              </p>
              <motion.div
                key={`mobile-intro-${step}`}
                initial={false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <h2 className="font-heading mt-1.5 text-[24px] leading-[30px] font-bold tracking-[-0.025em] text-[#110D1B] sm:text-[28px] sm:leading-[34px]">
                  {copy.introTitle.join(" ")}
                </h2>
                <p className="mt-1 text-[13.5px] leading-[20px] text-[#4A4358]">{copy.introDesc}</p>
              </motion.div>
            </div>

            <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col lg:my-auto lg:max-w-[700px] lg:flex-none">
              {/* 4-Step Horizontal Progress Indicator */}
              <OnboardingProgressBar
                currentStep={step}
                onSelectPreviousStep={onBack}
                disabled={disabled}
              />

              {/* Form Header */}
              <motion.div
                key={`card-header-${step}`}
                initial={false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="mt-3.5 xl:mt-5"
              >
                <h1 className="font-heading text-[22px] leading-[28px] font-bold tracking-[-0.025em] text-[#110D1B] sm:text-[26px] sm:leading-[32px] xl:text-[28px] xl:leading-[34px]">
                  {copy.cardTitle}
                </h1>
                <p className="mt-1 text-[13.5px] leading-[20px] text-[#4A4358] xl:mt-1.5 xl:text-[14px] xl:leading-[21px]">
                  {copy.cardDesc}
                </p>
              </motion.div>

              {children}
            </div>
          </section>
        </main>
      </div>
    </MotionConfig>
  );
}
