import { useState } from "react";
import { CheckCircle2, ClipboardList, MessageSquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTRIBUTION_AREA_META,
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_LABELS,
  FEEDBACK_TYPE_LABELS,
  type FeedbackCategory,
  type FeedbackImpactLevel,
  type FeedbackStatus,
  type FeedbackSubmissionType,
} from "@/lib/affiliates-engine";
import type { AffiliateWorkspaceState } from "@/lib/affiliates";

interface FeedbackCoDesignTabProps {
  state: AffiliateWorkspaceState;
  onSubmitFeedback: (input: {
    category: FeedbackCategory;
    submissionType: FeedbackSubmissionType;
    impactLevel: FeedbackImpactLevel;
    title: string;
    description: string;
  }) => void;
  onUpdateTestingAssignment: (assignmentId: string, notes: string) => void;
}

const CATEGORIES = Object.keys(FEEDBACK_CATEGORY_LABELS) as FeedbackCategory[];
const SUBMISSION_TYPES = Object.keys(FEEDBACK_TYPE_LABELS) as FeedbackSubmissionType[];

export function FeedbackCoDesignTab({
  state,
  onSubmitFeedback,
  onUpdateTestingAssignment,
}: FeedbackCoDesignTabProps) {
  const [category, setCategory] = useState<FeedbackCategory>("reward_programme");
  const [submissionType, setSubmissionType] =
    useState<FeedbackSubmissionType>("commercial_recommendation");
  const [impactLevel, setImpactLevel] = useState<FeedbackImpactLevel>("high");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<FeedbackStatus | "all">("all");
  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>(null);
  const [assignmentNotes, setAssignmentNotes] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (title.trim().length < 4) {
      setFormError("Please enter a concise summary title (at least 4 characters).");
      return;
    }
    if (description.trim().length < 10) {
      setFormError("Please describe your feedback, bug reproduction, or recommendation (at least 10 characters).");
      return;
    }

    try {
      onSubmitFeedback({
        category,
        submissionType,
        impactLevel,
        title: title.trim(),
        description: description.trim(),
      });
      setTitle("");
      setDescription("");
    } catch (err: any) {
      setFormError(err?.message || "Could not submit feedback.");
    }
  };

  const filteredFeedback = state.feedback.filter(
    (item) => statusFilter === "all" || item.status === statusFilter,
  );

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Structured Co-Design Feedback Submission Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl border border-border bg-card p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="size-4 text-primary" />
            <h2 className="font-display text-lg font-bold">Submit Structured Co-Design Feedback</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Every submission receives a tracked reference number, category, type, and transparent
            review outcome so product feedback never disappears into an unstructured chat.
          </p>

          {formError && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {formError}
            </p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="fb-category">Feedback category</Label>
            <select
              id="fb-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
              className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {FEEDBACK_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fb-type">Submission type</Label>
              <select
                id="fb-type"
                value={submissionType}
                onChange={(e) => setSubmissionType(e.target.value as FeedbackSubmissionType)}
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                {SUBMISSION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {FEEDBACK_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fb-impact">Impact level</Label>
              <select
                id="fb-impact"
                value={impactLevel}
                onChange={(e) => setImpactLevel(e.target.value as FeedbackImpactLevel)}
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fb-title">Title</Label>
            <Input
              id="fb-title"
              placeholder="e.g. Show 30-day attribution expiry countdown on referral details"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="rounded-xl"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fb-description">Details &amp; proposed improvement</Label>
            <Textarea
              id="fb-description"
              rows={4}
              placeholder="Share clear reproduction steps, commercial rationale, or usability observations..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="rounded-xl"
            />
          </div>

          <Button type="submit" variant="hero" className="w-full rounded-xl">
            Submit Feedback &amp; Generate Reference
          </Button>
        </form>

        {/* Feedback Backlog & Status Visibility */}
        <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold">Co-Design Feedback Tracker</h3>
              <p className="text-xs text-muted-foreground">
                {state.feedback.length} tracked submissions across all workflow stages.
              </p>
            </div>
            <select
              aria-label="Filter feedback by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as FeedbackStatus | "all")}
              className="h-9 rounded-xl border border-input bg-background px-3 text-xs"
            >
              <option value="all">All statuses</option>
              {(Object.keys(FEEDBACK_STATUS_LABELS) as FeedbackStatus[]).map((s) => (
                <option key={s} value={s}>
                  {FEEDBACK_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4 divide-y divide-border/60">
            {filteredFeedback.map((item) => (
              <article key={item.id} className="py-4 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-primary">
                    {item.referenceNumber}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {FEEDBACK_TYPE_LABELS[item.submissionType]} ·{" "}
                    {FEEDBACK_CATEGORY_LABELS[item.category]} · Impact: {item.impactLevel} ·{" "}
                    <strong className="text-foreground">{FEEDBACK_STATUS_LABELS[item.status]}</strong>
                  </span>
                </div>
                <h4 className="font-display text-base font-bold text-foreground">{item.title}</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
                <p className="text-[11px] text-muted-foreground font-mono">
                  Submitted by {item.creatorHandle} ({item.creatorCountry}) ·{" "}
                  {new Date(item.createdAt).toLocaleDateString()}
                </p>
                {item.teamResponse && (
                  <div className="mt-2 rounded-xl border border-border/80 bg-secondary/40 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-foreground">Programme Team Response: </span>
                    <span className="text-muted-foreground">{item.teamResponse}</span>
                  </div>
                )}
              </article>
            ))}
            {filteredFeedback.length === 0 && (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No feedback items match this status filter.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Product Testing Assignments */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center gap-2">
          <ClipboardList className="size-4 text-primary" />
          <h3 className="font-display text-lg font-bold">Founding Cohort Product Testing Assignments</h3>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Structured testing missions across attribution, mobile usability, settlement clarity, and
          DOT BUILD V1 funnel transparency.
        </p>

        <div className="mt-4 divide-y divide-border/60">
          {state.testingAssignments.map((task) => {
            const editing = activeAssignmentId === task.id;
            return (
              <div key={task.id} className="py-4 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {CONTRIBUTION_AREA_META[task.contributionArea].label} · Assigned to{" "}
                      <span className="font-mono">{task.creatorHandle}</span> · Due{" "}
                      <span className="font-mono tabular-nums">
                        {new Date(task.dueAt).toLocaleDateString()}
                      </span>
                    </p>
                    <h4 className="mt-0.5 font-semibold text-sm text-foreground">{task.title}</h4>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-semibold text-foreground">
                      Status: {task.status}
                    </span>
                    {task.status !== "verified" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setActiveAssignmentId(editing ? null : task.id);
                          setAssignmentNotes(task.submissionNotes ?? "");
                        }}
                        className="rounded-xl text-xs whitespace-nowrap shrink-0"
                      >
                        {editing ? "Close" : "Submit Test Notes"}
                      </Button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed">{task.instructions}</p>

                {task.submissionNotes && !editing && (
                  <p className="text-xs text-foreground flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 text-primary shrink-0" />
                    <span>Recorded findings: {task.submissionNotes}</span>
                  </p>
                )}

                {editing && (
                  <div className="mt-2 flex flex-col sm:flex-row gap-2">
                    <Input
                      aria-label={`Test findings for ${task.title}`}
                      placeholder="Record your device, test result, or defect reference..."
                      value={assignmentNotes}
                      onChange={(e) => setAssignmentNotes(e.target.value)}
                      className="rounded-xl text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="hero"
                      onClick={() => {
                        if (assignmentNotes.trim().length < 5) return;
                        onUpdateTestingAssignment(task.id, assignmentNotes.trim());
                        setActiveAssignmentId(null);
                        setAssignmentNotes("");
                      }}
                      className="rounded-xl whitespace-nowrap shrink-0"
                    >
                      Save Findings
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
