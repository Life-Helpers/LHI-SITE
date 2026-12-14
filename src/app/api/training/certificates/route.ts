import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { sendCertificateEmail } from "@/lib/email/notifications";
import { gradeExam, issueCertificate } from "@/lib/training/grading";
import { getCurrentLearner, updateLearnerProgress } from "@/lib/training/learners";
import { rateLimited } from "@/lib/rate-limit";
import { formError } from "@/lib/validation";

const schema = z.object({
  courseId: z.string().min(1).max(80),
  organization: z.string().trim().max(120).optional(),
  answers: z.record(z.string(), z.number().int().min(0).max(10)),
});

const ATTEMPTS_PER_DAY = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export async function POST(req: NextRequest) {
  // Light abuse protection: 20 attempts per IP per hour.
  if (await rateLimited(req, "certificates", 20)) {
    return NextResponse.json({ error: "Too many attempts. Please try again in an hour." }, { status: 429 });
  }

  const learner = await getCurrentLearner();
  if (!learner) return NextResponse.json({ error: "Sign in to take the assessment." }, { status: 401 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: formError(parsed.error, "Invalid submission.") }, { status: 400 });
  }
  const { courseId, organization, answers } = parsed.data;
  const graded = await gradeExam(courseId, answers);
  if (!graded) return NextResponse.json({ error: "Unknown course." }, { status: 404 });
  const done = learner.progress[courseId]?.completed ?? [];
  if (!graded.course.lessons.every((l) => done.includes(l.id))) {
    return NextResponse.json({ error: "Complete every lesson before taking the final assessment." }, { status: 403 });
  }

  // A few attempts a day, counted in the same write that records the attempt, so parallel requests can't slip past.
  const now = Date.now();
  let allowed = false;
  const saved = await updateLearnerProgress(learner.id, courseId, (p) => {
    const recent = (p.attemptTimes ?? []).filter((t) => now - Date.parse(t) < DAY_MS);
    allowed = recent.length < ATTEMPTS_PER_DAY;
    return allowed ? { ...p, attempts: (p.attempts ?? 0) + 1, lastScore: graded.score, attemptTimes: [...recent, new Date(now).toISOString()] } : { ...p, attemptTimes: recent };
  });
  const attemptsLeft = ATTEMPTS_PER_DAY - (saved?.attemptTimes?.length ?? 0);
  if (!allowed) {
    const next = new Date(Date.parse(saved!.attemptTimes![0]) + DAY_MS);
    return NextResponse.json({ error: `You've used your ${ATTEMPTS_PER_DAY} attempts for today. Review the lessons, then try again after ${next.toLocaleString("en-GB", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })} (Lagos time).` }, { status: 429 });
  }
  // Only the score: listing the wrong questions would let anyone pass by trial and error.
  if (!graded.passed) {
    return NextResponse.json({ passed: false, score: graded.score, passMark: graded.course.passMark, attemptsLeft });
  }

  const certificate = await issueCertificate({
    courseId,
    courseTitle: graded.course.title,
    // Always the account name, so a certificate can't be made out to someone else.
    name: learner.name,
    email: learner.email,
    organization: organization || learner.organization || undefined,
    score: graded.score,
  });
  const alreadyHad = learner.progress[courseId]?.certificateId === certificate.id;
  await updateLearnerProgress(learner.id, courseId, (p) => ({ ...p, certificateId: certificate.id, score: graded.score }));
  if (!alreadyHad) {
    await sendCertificateEmail({ name: certificate.name, email: learner.email, courseTitle: certificate.courseTitle, code: certificate.id, score: graded.score });
  }
  return NextResponse.json({ passed: true, score: graded.score, certificateId: certificate.id, name: certificate.name });
}
