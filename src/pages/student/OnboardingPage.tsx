import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Check, ChevronLeft, ChevronRight, ExternalLink, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "@/components/ui/avatar";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { useAppAuth } from "@/providers/AuthProvider";
import { uploadMediaToCloudinary } from "@/services/cloudinary.service";
import { optimizeImageForUpload } from "@/services/imageOptimization";
import { completeStudentOnboarding } from "@/services/user.service";
import {
  DEFAULT_ELIGIBLE_DEPARTMENTS,
  DEFAULT_ELIGIBLE_DIVISIONS,
} from "@shared/constants/programme";
import { contactNumberSchema, isValidLinkedInProfileUrl, muIdSchema } from "@shared/validation/schemas";

export function OnboardingPage() {
  const { user, challenge, isAdmin, onboardingCompleted, refreshSession, getAccessToken } =
    useAppAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [department, setDepartment] = useState("");
  const [division, setDivision] = useState("");
  const [academicYear, setAcademicYear] = useState("First Year");
  const [muId, setMuId] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [contactNumber, setContactNumber] = useState("");

  const [useOAuthAvatar, setUseOAuthAvatar] = useState(true);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(user?.avatarUrl ?? null);
  const [avatarEvidenceId, setAvatarEvidenceId] = useState<string | null>(null);
  const [avatarSecureUrl, setAvatarSecureUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [rulesAcknowledged, setRulesAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (isAdmin) return <Navigate to="/admin/dashboard" replace />;
  if (onboardingCompleted) return <Navigate to="/student/dashboard" replace />;

  const departments = challenge?.config.eligibleDepartments ?? [...DEFAULT_ELIGIBLE_DEPARTMENTS];
  const divisions = challenge?.config.eligibleDivisions ?? [...DEFAULT_ELIGIBLE_DIVISIONS];

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const db = getFirestoreDb();
    if (!file || !db || !user?.id) return;
    setErrorMsg(null);
    setUploadingAvatar(true);
    try {
      const optimized = await optimizeImageForUpload(file, "profile_avatar");
      const uploaded = await uploadMediaToCloudinary({
        db,
        uid: user.id,
        getIdToken: getAccessToken,
        file: optimized,
        purpose: "profile_avatar",
      });
      setAvatarEvidenceId(uploaded.evidenceId);
      setAvatarSecureUrl(uploaded.secureUrl);
      setUseOAuthAvatar(false);
      setAvatarPreview(uploaded.secureUrl || URL.createObjectURL(optimized));
      toast.success("Profile picture uploaded to Cloudinary.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not upload profile picture.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleNextStep = () => {
    setErrorMsg(null);
    if (step === 1) {
      if (fullName.trim().length < 2) return setErrorMsg("Enter your full name.");
      if (!department) return setErrorMsg("Select your department.");
      if (!division) return setErrorMsg("Select your class or division.");
    }
    if (step === 2) {
      const muCheck = muIdSchema.safeParse(muId);
      if (!muCheck.success) return setErrorMsg(muCheck.error.issues[0]?.message ?? "Invalid µ-ID.");
      if (!isValidLinkedInProfileUrl(linkedinUrl)) {
        return setErrorMsg(
          "Enter a genuine LinkedIn profile URL (e.g. https://www.linkedin.com/in/your-actual-handle)."
        );
      }
      const contactCheck = contactNumberSchema.safeParse(contactNumber);
      if (!contactCheck.success) {
        return setErrorMsg(
          contactCheck.error.issues[0]?.message ?? "Enter a valid phone or WhatsApp number."
        );
      }
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const db = getFirestoreDb();
    if (!db || !user) return;
    if (!rulesAcknowledged) {
      setErrorMsg("You must acknowledge all programme rules to complete registration.");
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await completeStudentOnboarding({
        db,
        uid: user.id,
        email: user.email,
        currentPhotoUrl: user.avatarUrl,
        avatarUrlOverride: avatarSecureUrl,
        input: {
          fullName: fullName.trim(),
          department,
          division,
          academicYear: academicYear.trim(),
          muId: muId.trim(),
          linkedinUrl: linkedinUrl.trim(),
          contactNumber: contactNumber.trim(),
          avatarEvidenceId,
          useOAuthAvatar,
          rulesAcknowledged: true,
        },
      });
      await refreshSession();
      toast.success("Registration completed! Now set your 30-day personal goal.");
      navigate("/student/goal", { replace: true });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to complete registration. Review your details."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9F7FD] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
            µMENT Student Onboarding · Step {step} of 4
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold text-[#181322] sm:text-3xl">
            Complete your AUDERE ’26 profile
          </h1>
        </div>

        <div className="mb-6 grid grid-cols-4 gap-2">
          {["Personal details", "Identity & contact", "Profile photo", "Rules"].map((label, i) => (
            <div key={label} className="space-y-1">
              <div
                className={`h-1.5 rounded-full ${
                  i + 1 <= step ? "bg-[#6D28D9]" : "bg-[#E7E0F0]"
                }`}
              />
              <p className="hidden text-[11px] font-medium text-[#625B70] sm:block">{label}</p>
            </div>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {step === 1 && "1. Personal & Academic Details"}
              {step === 2 && "2. µLearn Identity, LinkedIn & Contact Info"}
              {step === 3 && "3. Profile Picture"}
              {step === 4 && "4. Programme Rules Acknowledgement"}
            </CardTitle>
            <CardDescription>
              {step === 1 &&
                "Your verified Google email cannot be altered here. Confirm your full name, department, and division."}
              {step === 2 &&
                "µLearn SBC administrators use your µ-ID, LinkedIn profile, and contact number to verify participation and reach you regarding updates."}
              {step === 3 &&
                "Keep your Google picture or upload a custom photo optimized via Cloudinary."}
              {step === 4 &&
                "Review and acknowledge the 30-day strict consistency requirements."}
            </CardDescription>
          </CardHeader>

          <CardContent>
            {errorMsg && (
              <div
                role="alert"
                className="mb-5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#B91C1C]"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {step === 1 && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-email">Verified email</Label>
                    <Input id="onb-email" value={user?.email ?? ""} disabled />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-name">Full name</Label>
                    <Input
                      id="onb-name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      required
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Department</Label>
                      <Select value={department} onValueChange={setDepartment}>
                        <SelectTrigger aria-label="Department">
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
                    </div>
                    <div className="space-y-1.5">
                      <Label>Class / Division</Label>
                      <Select value={division} onValueChange={setDivision}>
                        <SelectTrigger aria-label="Class or Division">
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
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-year">Academic year</Label>
                    <Input
                      id="onb-year"
                      value={academicYear}
                      onChange={(e) => setAcademicYear(e.target.value)}
                      placeholder="First Year"
                    />
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-muid">µ-ID (Mandatory)</Label>
                    <Input
                      id="onb-muid"
                      value={muId}
                      onChange={(e) => setMuId(e.target.value)}
                      placeholder="e.g. aarav@mulearn"
                      required
                    />
                    <p className="text-xs text-[#625B70]">
                      Must end with{" "}
                      <code className="rounded bg-[#F3EEFC] px-1 py-0.5 font-mono text-[#6D28D9]">
                        @mulearn
                      </code>{" "}
                      and match your active µLearn dashboard identity. Each µ-ID belongs to one
                      participant.
                    </p>
                    <p className="text-xs text-[#625B70]">
                      Don&apos;t have a µ-ID yet?{" "}
                      <a
                        href="https://youtu.be/IwpOmzSqYao?si=9qJybN4kYAuDBkcV"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#6D28D9] hover:underline"
                      >
                        Create a µLearn account by following this video guide
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-linkedin">LinkedIn Profile URL (Mandatory)</Label>
                    <Input
                      id="onb-linkedin"
                      type="url"
                      value={linkedinUrl}
                      onChange={(e) => setLinkedinUrl(e.target.value)}
                      placeholder="https://www.linkedin.com/in/your-profile"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-contact">Phone / WhatsApp Contact Number (Mandatory)</Label>
                    <Input
                      id="onb-contact"
                      type="tel"
                      value={contactNumber}
                      onChange={(e) => setContactNumber(e.target.value)}
                      placeholder="+91 98765 43210"
                      required
                    />
                    <p className="text-xs text-[#625B70]">
                      Visible only to µLearn SBC coordinators for programme communication and verification.
                    </p>
                  </div>
                </>
              )}

              {step === 3 && (
                <div className="flex flex-col items-center gap-4 rounded-xl border border-[#E7E0F0] bg-[#F9F7FD] p-6">
                  <Avatar className="h-24 w-24">
                    {avatarPreview ? (
                      <AvatarImage src={avatarPreview} alt={fullName || "Preview"} />
                    ) : null}
                    <AvatarFallback className="text-xl">{getInitials(fullName)}</AvatarFallback>
                  </Avatar>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E7E0F0] bg-white px-4 py-2 text-sm font-medium text-[#181322] hover:bg-[#F3EEFC]">
                      <Upload className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
                      {uploadingAvatar ? "Compressing & uploading..." : "Upload custom photo"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        disabled={uploadingAvatar}
                        onChange={handleAvatarFile}
                      />
                    </label>
                    {!useOAuthAvatar && user?.avatarUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setUseOAuthAvatar(true);
                          setAvatarEvidenceId(null);
                          setAvatarSecureUrl(null);
                          setAvatarPreview(user.avatarUrl);
                        }}
                      >
                        Use Google photo
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-[#625B70]">
                    Optional. Images are automatically optimized to WebP (max 500 KB).
                  </p>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4">
                  <ul className="space-y-2 rounded-xl border border-[#E7E0F0] bg-[#F9F7FD] p-4 text-sm text-[#181322]">
                    {[
                      "The challenge lasts 30 days in Asia/Kolkata (IST) time.",
                      "Daily activity towards my approved personal goal is mandatory.",
                      "At least one µLearn dashboard task is mandatory every day.",
                      "Publishing a LinkedIn update with required hashtags is mandatory.",
                      "Activities are submitted during the next-day window (00:00 IST to midnight).",
                      "Missing even one submission window breaks consistency and official eligibility.",
                      "µLearn SBC administrators manually verify all submitted activities.",
                    ].map((rule) => (
                      <li key={rule} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" aria-hidden="true" />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>

                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#DDD6FE] bg-white p-3.5 text-sm">
                    <Checkbox
                      checked={rulesAcknowledged}
                      onCheckedChange={(v) => setRulesAcknowledged(v === true)}
                    />
                    <span className="leading-snug text-[#181322]">
                      I understand and accept all µMENT AUDERE ’26 rules and strict 30-day
                      consistency criteria.
                    </span>
                  </label>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[#E7E0F0] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  disabled={step === 1 || submitting}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Back
                </Button>

                {step < 4 ? (
                  <Button type="button" onClick={handleNextStep}>
                    Continue
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button type="submit" disabled={submitting || !rulesAcknowledged}>
                    {submitting ? "Completing registration..." : "Complete Registration"}
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
