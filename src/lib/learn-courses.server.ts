import type {
  LearnAssessmentQuestion,
  LearnCourse,
  LearnCourseContent,
  LearnCourseSummary,
  LearnLesson,
} from "@/lib/learn";

function makeStandardLessons(coursePrefix: string, titles: string[]): LearnLesson[] {
  return titles.map((title, i) => ({
    id: `${coursePrefix}-l${i + 1}`,
    playNumber: i + 1,
    title,
    summary: `Applied execution playbook covering ${title.toLowerCase()} with field templates and measurable founder outputs.`,
    estimatedMinutes: 18 + (i % 3) * 6,
    hasExercise: i === 0 || i === Math.floor(titles.length / 2) || i === titles.length - 1,
    ...(i === 0 || i === Math.floor(titles.length / 2) || i === titles.length - 1
      ? {
          exercisePrompt: `Document one concrete implementation step for "${title}" applied to your real business or venture (min 15 characters).`,
        }
      : {}),
  }));
}

function makeStandardAssessment(shortTitle: string): LearnAssessmentQuestion[] {
  return [
    {
      id: "q1",
      prompt: `What is the primary proof of completion in ${shortTitle}?`,
      options: [
        "Opening lesson slides quickly without taking action",
        "Documented practical execution evidence and passing the completion assessment",
        "Buying extra DOT credits",
      ],
      correctIndex: 1,
    },
    {
      id: "q2",
      prompt: `How should founders measure real progress when applying ${shortTitle}?`,
      options: [
        "Observed customer traction, validated deliverables, and honest unit metrics",
        "Fabricated impressions and vanity counts",
        "Skipping customer discovery completely",
      ],
      correctIndex: 0,
    },
    {
      id: "q3",
      prompt: `What happens to completed lessons and earned certificates if a membership expires?`,
      options: [
        "All completed work is permanently erased",
        "Historical progress, submissions, and certificates remain permanently retained",
        "Certificates are revoked immediately",
      ],
      correctIndex: 1,
    },
  ];
}

export const PING_LEARN_COURSES: readonly LearnCourse[] = [
  {
    slug: "leapfrog",
    sortOrder: 1,
    title: "LEAPFROG — Build a Successful Business in 90 Days Using AI",
    shortTitle: "Leapfrog",
    subtitle:
      "Seven strategic plays to validate, launch, and generate real traction in 90 days using AI.",
    description:
      "Included with Builder Plus (₦3,000) and Builder Pro (₦30,000). Complete all seven strategic plays, practical exercises, and the verified completion assessment to earn your permanent Leapfrog certificate and unlock periodic Builder Plus course releases.",
    isEntryCourse: true,
    referenceValueUsd: 2000,
    approvedGrantAllocationDot: 100,
    deliveryCostEstimateUsd: 45,
    minAssessmentScore: 70,
    lessons: [
      {
        id: "leapfrog-play-1",
        playNumber: 1,
        title: "Play 1: Problem Discovery & Market Selection",
        summary:
          "Identify high-urgency customer problems and size addressable demand using AI research.",
        estimatedMinutes: 25,
        hasExercise: true,
        exercisePrompt:
          "Define the exact problem you are solving, who experiences it weekly, and what evidence proves urgency.",
      },
      {
        id: "leapfrog-play-2",
        playNumber: 2,
        title: "Play 2: Offer Architecture & Value Design",
        summary:
          "Structure a clear, deliverable offer with transparent pricing and measurable outcomes.",
        estimatedMinutes: 25,
        hasExercise: false,
      },
      {
        id: "leapfrog-play-3",
        playNumber: 3,
        title: "Play 3: Rapid AI-Assisted Prototyping",
        summary: "Build a testable minimum viable product or service workflow in under 14 days.",
        estimatedMinutes: 30,
        hasExercise: true,
        exercisePrompt:
          "Describe the minimum deliverable prototype or pilot service you built and how a customer can test it.",
      },
      {
        id: "leapfrog-play-4",
        playNumber: 4,
        title: "Play 4: First 10 Customers & Proof of Willingness to Pay",
        summary:
          "Run structured customer interviews, pilot offers, and ethical closing conversations.",
        estimatedMinutes: 25,
        hasExercise: false,
      },
      {
        id: "leapfrog-play-5",
        playNumber: 5,
        title: "Play 5: Distribution Engine on Ping",
        summary:
          "Publish authentic Pings, Clips, and Hub updates that attract early adopters and partners.",
        estimatedMinutes: 20,
        hasExercise: false,
      },
      {
        id: "leapfrog-play-6",
        playNumber: 6,
        title: "Play 6: AI Operations & Delivery Automation",
        summary:
          "Systematise onboarding, fulfillment, and customer support with human-in-the-loop QA.",
        estimatedMinutes: 25,
        hasExercise: false,
      },
      {
        id: "leapfrog-play-7",
        playNumber: 7,
        title: "Play 7: 90-Day Traction Review & Scale Roadmap",
        summary:
          "Audit unit economics, retention, and documented milestones for your next 90 days.",
        estimatedMinutes: 30,
        hasExercise: true,
        exercisePrompt:
          "Summarize your 90-day traction evidence, customer feedback, and top operational bottleneck.",
      },
    ],
    assessmentQuestions: [
      {
        id: "lf-q1",
        prompt: "In Leapfrog Play 1–3, what must come before scaling marketing spend?",
        options: [
          "Purchasing paid visibility without talking to users",
          "Validating an urgent problem and testing a real deliverable with early customers",
          "Registering ten domain names",
        ],
        correctIndex: 1,
      },
      {
        id: "lf-q2",
        prompt: "How should AI workflows be deployed in Play 6 (AI Operations)?",
        options: [
          "With human supervision, clear quality checks, and documented customer value",
          "Without reviewing outputs sent to paying customers",
          "Only to inflate engagement metrics",
        ],
        correctIndex: 0,
      },
      {
        id: "lf-q3",
        prompt: "What unlocks Builder Plus periodic access to additional Ping Learn courses?",
        options: [
          "Simply opening Lesson 1 and clicking mark complete",
          "Completing all required Leapfrog plays, practical exercises, and passing the completion assessment while maintaining an active qualifying membership",
          "Sending direct messages to other learners",
        ],
        correctIndex: 1,
      },
    ],
  },
  {
    slug: "brand-builder",
    sortOrder: 2,
    title: "Brand Builder",
    shortTitle: "Brand Builder",
    subtitle: "Positioning, visual identity, narrative clarity, and brand trust architecture.",
    description:
      "Craft category positioning, voice guidelines, and proof-driven brand storytelling that differentiates your venture.",
    isEntryCourse: false,
    referenceValueUsd: 1000,
    approvedGrantAllocationDot: 60,
    deliveryCostEstimateUsd: 25,
    minAssessmentScore: 70,
    lessons: makeStandardLessons("bb", [
      "Category Positioning & Differentiation",
      "Customer Narrative & Messaging Hierarchy",
      "Visual Identity Systems",
      "Proof-Led Brand Credibility",
      "Consistent Multi-Channel Presence",
      "Brand Trust Audit",
    ]),
    assessmentQuestions: makeStandardAssessment("Brand Builder"),
  },
  {
    slug: "be-fundable",
    sortOrder: 3,
    title: "Be Fundable",
    shortTitle: "Be Fundable",
    subtitle: "Capital readiness, data rooms, governance, and credible investor storytelling.",
    description:
      "Prepare investor-grade documentation, clean cap tables, milestone narratives, and grant/equity readiness.",
    isEntryCourse: false,
    referenceValueUsd: 1000,
    approvedGrantAllocationDot: 60,
    deliveryCostEstimateUsd: 25,
    minAssessmentScore: 70,
    lessons: makeStandardLessons("bf", [
      "Capital Pathways: Grants, Debt & Equity",
      "Metrics Investors Actually Verify",
      "Data Room & Governance Hygiene",
      "Pitch Narrative Grounded in Evidence",
      "Investor Outreach & Pipeline Discipline",
      "Term Sheets & Dilution Protection",
    ]),
    assessmentQuestions: makeStandardAssessment("Be Fundable"),
  },
  {
    slug: "content-engine",
    sortOrder: 4,
    title: "Content Engine",
    shortTitle: "Content Engine",
    subtitle: "Repeatable creator & founder storytelling across Pings, Clips, and Hubs.",
    description:
      "Design a sustainable publishing cadence that turns lived building milestones into inbound trust and opportunities.",
    isEntryCourse: false,
    referenceValueUsd: 900,
    approvedGrantAllocationDot: 50,
    deliveryCostEstimateUsd: 20,
    minAssessmentScore: 70,
    lessons: makeStandardLessons("ce", [
      "Documenting Real Execution Over Hype",
      "Short-Form Video Storytelling with Ping Clips",
      "Topic & DOT Tag Discovery Architecture",
      "Editorial Repurposing Systems",
      "Audience Feedback & Community Loops",
      "Conversion Without Spam",
    ]),
    assessmentQuestions: makeStandardAssessment("Content Engine"),
  },
  {
    slug: "growth-engine",
    sortOrder: 5,
    title: "Growth Engine",
    shortTitle: "Growth Engine",
    subtitle: "Acquisition loops, retention instrumentation, referrals, and unit economics.",
    description:
      "Engineer compounding customer growth based on observed retention, referrals, and disciplined CAC/LTV.",
    isEntryCourse: false,
    referenceValueUsd: 900,
    approvedGrantAllocationDot: 50,
    deliveryCostEstimateUsd: 20,
    minAssessmentScore: 70,
    lessons: makeStandardLessons("ge", [
      "Retention Before Acquisition",
      "Activation & Time-to-Value",
      "Referral & Network Distribution Loops",
      "Channel Experimentation & Attribution",
      "Pricing & Expansion Mechanics",
      "Honest Growth Telemetry",
    ]),
    assessmentQuestions: makeStandardAssessment("Growth Engine"),
  },
  {
    slug: "ai-operator",
    sortOrder: 6,
    title: "AI Operator",
    shortTitle: "AI Operator",
    subtitle: "Operational AI workflows for research, support, QA, and internal velocity.",
    description:
      "Build durable, privacy-respecting AI workflows that multiply small team capacity safely.",
    isEntryCourse: false,
    referenceValueUsd: 900,
    approvedGrantAllocationDot: 50,
    deliveryCostEstimateUsd: 20,
    minAssessmentScore: 70,
    lessons: makeStandardLessons("aio", [
      "Workflow Auditing & Automation ROI",
      "Prompt Engineering & Structured Outputs",
      "Knowledge Bases & Retrieval Hygiene",
      "Customer Support & Triage Copilots",
      "Privacy, Consent & Human-in-the-Loop Controls",
      "Reliability Monitoring",
    ]),
    assessmentQuestions: makeStandardAssessment("AI Operator"),
  },
  {
    slug: "sales-playbook",
    sortOrder: 7,
    title: "The Sales Playbook",
    shortTitle: "The Sales Playbook",
    subtitle: "Consultative discovery, pipeline management, proposals, and closing.",
    description:
      "Build an ethical, repeatable revenue process from first outreach through signed contracts and renewals.",
    isEntryCourse: false,
    referenceValueUsd: 900,
    approvedGrantAllocationDot: 50,
    deliveryCostEstimateUsd: 20,
    minAssessmentScore: 70,
    lessons: makeStandardLessons("sp", [
      "Ideal Customer Profiling & Qualification",
      "Discovery Calls That Uncover Urgency",
      "Value-Based Proposals & Pricing Defence",
      "Handling Objections Honestly",
      "CRM Pipeline Hygiene & Follow-Up Cadence",
      "Account Expansion & Referrals",
    ]),
    assessmentQuestions: makeStandardAssessment("The Sales Playbook"),
  },
  {
    slug: "money-matters",
    sortOrder: 8,
    title: "Money Matters",
    shortTitle: "Money Matters",
    subtitle: "Cash-flow discipline, gross margins, compliance, and financial resilience.",
    description:
      "Master business financial hygiene, runway planning, invoicing discipline, and sustainable profitability.",
    isEntryCourse: false,
    referenceValueUsd: 800,
    approvedGrantAllocationDot: 40,
    deliveryCostEstimateUsd: 18,
    minAssessmentScore: 70,
    lessons: makeStandardLessons("mm", [
      "Separating Personal & Business Accounts",
      "Gross Margin & Unit Economics",
      "13-Week Cash-Flow Forecasting",
      "Tax, Compliance & Recordkeeping",
      "Working Capital & Pricing Resilience",
    ]),
    assessmentQuestions: makeStandardAssessment("Money Matters"),
  },
  {
    slug: "build-your-team",
    sortOrder: 9,
    title: "Build Your Team",
    shortTitle: "Build Your Team",
    subtitle: "Hiring scorecards, delegation, onboarding, and high-trust execution.",
    description:
      "Recruit, onboard, and lead mission-aligned collaborators while maintaining clear ownership and culture.",
    isEntryCourse: false,
    referenceValueUsd: 800,
    approvedGrantAllocationDot: 40,
    deliveryCostEstimateUsd: 18,
    minAssessmentScore: 70,
    lessons: makeStandardLessons("byt", [
      "Role Scorecards & Work-Sample Hiring",
      "30-60-90 Day Onboarding Plans",
      "Clear Delegation & Decision Ownership",
      "Operating Rhythms & Feedback Culture",
      "Retention & Sustainable Incentives",
    ]),
    assessmentQuestions: makeStandardAssessment("Build Your Team"),
  },
  {
    slug: "scale-without-borders",
    sortOrder: 10,
    title: "Scale Without Borders",
    shortTitle: "Scale Without Borders",
    subtitle: "Cross-border payments, regional distribution, localisation, and expansion.",
    description:
      "Expand responsibly across African and international markets using localised channels and compliant infrastructure.",
    isEntryCourse: false,
    referenceValueUsd: 800,
    approvedGrantAllocationDot: 40,
    deliveryCostEstimateUsd: 18,
    minAssessmentScore: 70,
    lessons: makeStandardLessons("swb", [
      "Market Entry Sequencing & Local Proof",
      "Cross-Border Payments & Multi-Currency Pricing",
      "Localisation & Regulatory Compliance",
      "Distribution Partnerships & Channel Allies",
      "Global Quality Standards from Day One",
    ]),
    assessmentQuestions: makeStandardAssessment("Scale Without Borders"),
  },
] as const;

export function getLearnCourseCatalog(): LearnCourseSummary[] {
  return PING_LEARN_COURSES.map((course) => ({
    slug: course.slug,
    sortOrder: course.sortOrder,
    title: course.title,
    shortTitle: course.shortTitle,
    subtitle: course.subtitle,
    description: course.description,
    isEntryCourse: course.isEntryCourse,
    referenceValueUsd: course.referenceValueUsd,
    approvedGrantAllocationDot: course.approvedGrantAllocationDot,
    deliveryCostEstimateUsd: course.deliveryCostEstimateUsd,
    minAssessmentScore: course.minAssessmentScore,
    lessonCount: course.lessons.length,
  }));
}

export function getPrivateLearnCourse(courseSlug: string): LearnCourse | undefined {
  return PING_LEARN_COURSES.find((course) => course.slug === courseSlug);
}

export function getClientLearnCourse(courseSlug: string): LearnCourseContent | undefined {
  const course = getPrivateLearnCourse(courseSlug);
  if (!course) return undefined;
  const assessmentQuestions = course.assessmentQuestions.map(({ id, prompt, options }) => ({
    id,
    prompt,
    options,
  }));
  return { ...course, assessmentQuestions };
}

export interface LearnCourseEntitlementState {
  access_status: string;
  expires_at: string | null;
}

export function isLearnEntitlementAccessible(
  entitlement: LearnCourseEntitlementState | undefined,
  nowMs = Date.now(),
): boolean {
  if (!entitlement) return false;
  if (entitlement.access_status === "completed_retained") return true;
  if (entitlement.access_status !== "active") return false;
  return entitlement.expires_at === null || Date.parse(entitlement.expires_at) > nowMs;
}

export function getEntitledLearnCourseContent(
  entitlements: Array<LearnCourseEntitlementState & { course_slug: string }>,
  nowMs = Date.now(),
): LearnCourseContent[] {
  return entitlements
    .filter((entitlement) => isLearnEntitlementAccessible(entitlement, nowMs))
    .flatMap((entitlement) => {
      const course = getClientLearnCourse(entitlement.course_slug);
      return course ? [course] : [];
    });
}

export function gradePrivateLearnAssessment(
  courseSlug: string,
  answers: Record<string, number>,
): number {
  const course = getPrivateLearnCourse(courseSlug);
  if (!course) throw new Error("Course not found.");
  const questionIds = course.assessmentQuestions.map((question) => question.id);
  if (Object.keys(answers).length !== questionIds.length) {
    throw new Error("Answer every assessment question.");
  }
  let correct = 0;
  for (const question of course.assessmentQuestions) {
    const answer = answers[question.id];
    if (
      answer === undefined ||
      !Number.isInteger(answer) ||
      answer < 0 ||
      answer >= question.options.length
    ) {
      throw new Error("Assessment answer is invalid.");
    }
    if (answer === question.correctIndex) correct += 1;
  }
  return Math.round((correct / questionIds.length) * 100);
}
