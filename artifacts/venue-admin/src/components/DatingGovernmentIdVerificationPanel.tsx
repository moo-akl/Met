import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetDatingGovernmentIdVerificationReviewQueryKey,
  getListDatingGovernmentIdVerificationsQueryKey,
  useDecideDatingGovernmentIdVerification,
  useGetDatingGovernmentIdVerificationReview,
  useListDatingGovernmentIdVerifications,
  useRetryDatingGovernmentIdEvidenceDeletion,
  type DatingGovernmentIdVerificationAdminListItem,
} from "@workspace/api-client-react";
import {
  AlertCircle,
  Check,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

type StatusFilter = "pending" | "all" | "approved" | "rejected" | "cancelled" | "stale";

const statusLabel: Record<StatusFilter, string> = {
  pending: "Pending",
  all: "All requests",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
  stale: "Profile changed",
};

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : "—";
}

function statusVariant(status: DatingGovernmentIdVerificationAdminListItem["status"]) {
  if (status === "approved") return "default" as const;
  if (status === "rejected" || status === "cancelled") return "destructive" as const;
  if (status === "pending") return "secondary" as const;
  return "outline" as const;
}

export default function DatingGovernmentIdVerificationPanel() {
  const [filter, setFilter] = useState<StatusFilter>("pending");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [evidenceLoaded, setEvidenceLoaded] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const listQuery = useListDatingGovernmentIdVerifications(
    { status: filter },
    { query: { refetchInterval: filter === "pending" ? 30_000 : false } },
  );
  const items = listQuery.data ?? [];
  const detailQuery = useGetDatingGovernmentIdVerificationReview(
    selectedId ?? 0,
    { query: { enabled: selectedId !== null, staleTime: 0 } },
  );
  const detail = detailQuery.data;
  const decisionMutation = useDecideDatingGovernmentIdVerification();
  const cleanupMutation = useRetryDatingGovernmentIdEvidenceDeletion();
  const isWorking = decisionMutation.isPending || cleanupMutation.isPending;

  useEffect(() => {
    if (items.length === 0) {
      setSelectedId(null);
      return;
    }
    if (selectedId === null || !items.some((item) => item.id === selectedId)) {
      setSelectedId(items[0].id);
    }
  }, [items, selectedId]);

  useEffect(() => {
    setEvidenceLoaded(false);
    setRejectionReason("");
  }, [selectedId, detail?.evidenceUrl]);

  const refreshAfterChange = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: getListDatingGovernmentIdVerificationsQueryKey(),
      }),
      selectedId
        ? queryClient.invalidateQueries({
            queryKey: getGetDatingGovernmentIdVerificationReviewQueryKey(selectedId),
          })
        : Promise.resolve(),
    ]);
  };

  const decide = async (decision: "approve" | "reject") => {
    if (selectedId === null) return;
    const reason = rejectionReason.trim();
    if (decision === "reject" && reason.length < 4) {
      toast({
        title: "Add a clear reason",
        description: "Keep the note generic. Do not include ID numbers or other document details.",
        variant: "destructive",
      });
      return;
    }
    if (
      !window.confirm(
        decision === "approve"
          ? "Approve this manual ID review? The private ID image will be deleted immediately."
          : "Reject this request? The user will see your note, and the private image will be deleted.",
      )
    ) {
      return;
    }
    try {
      await decisionMutation.mutateAsync({
        requestId: selectedId,
        data: { decision, ...(reason ? { reason } : {}) },
      });
      toast({
        title: decision === "approve" ? "ID review approved" : "Request rejected",
        description: "The private image was deleted or flagged for cleanup.",
      });
      await refreshAfterChange();
    } catch {
      toast({
        title: "Could not save the decision",
        description: "The profile may have changed, or another admin may have decided this request. Refresh and review it again.",
        variant: "destructive",
      });
    }
  };

  const retryCleanup = async (id: number) => {
    try {
      await cleanupMutation.mutateAsync({ requestId: id });
      toast({ title: "Private ID image removed" });
      await refreshAfterChange();
    } catch {
      toast({
        title: "Cleanup failed",
        description: "The image remains private. Retry cleanup again later.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <p className="font-semibold">Dating government-ID review</p>
          <p className="text-sm text-muted-foreground">
            Compare the ID photo with the current Dating profile photo and age.
            Manual review does not prove document authenticity or liveness.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filter ID review requests"
            value={filter}
            onChange={(event) => setFilter(event.target.value as StatusFilter)}
            className="h-9 rounded-md border bg-background px-3 text-sm"
          >
            {(Object.keys(statusLabel) as StatusFilter[]).map((status) => (
              <option key={status} value={status}>
                {statusLabel[status]}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            size="icon"
            aria-label="Refresh ID review requests"
            onClick={() => void listQuery.refetch()}
            disabled={listQuery.isFetching}
          >
            {listQuery.isFetching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {listQuery.isError ? (
        <div className="m-4 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 text-destructive" />
            <div className="flex-1">
              <p className="font-medium">Could not load ID review requests.</p>
              <Button
                variant="link"
                className="h-auto p-0"
                onClick={() => void listQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(270px,0.38fr)_minmax(0,1fr)]">
        <div className="min-h-0 overflow-y-auto border-b lg:border-b-0 lg:border-r">
          {listQuery.isLoading ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3].map((item) => (
                <div key={item} className="h-24 animate-pulse rounded-lg bg-muted" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No {filter === "all" ? "" : `${statusLabel[filter].toLowerCase()} `}
              ID review requests.
            </div>
          ) : (
            <div className="space-y-2 p-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-lg border p-3 transition-colors ${
                    selectedId === item.id
                      ? "border-primary bg-primary/5"
                      : "hover:bg-muted/60"
                  }`}
                >
                  <button
                    type="button"
                    className="w-full text-left"
                    onClick={() => setSelectedId(item.id)}
                    aria-current={selectedId === item.id ? "true" : undefined}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium">{item.displayName}</span>
                      <Badge variant={statusVariant(item.status)}>
                        {statusLabel[item.status as StatusFilter] ?? item.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Age {item.profileAge ?? "unavailable"} · {formatDate(item.submittedAt)}
                    </p>
                    {item.profileChanged ? (
                      <p className="mt-2 text-xs font-medium text-amber-700">
                        Dating photos or age changed since submission
                      </p>
                    ) : null}
                  </button>
                  {item.cleanupPending ? (
                    <Button
                      variant="link"
                      className="mt-2 h-auto p-0 text-xs"
                      onClick={() => void retryCleanup(item.id)}
                      disabled={isWorking}
                    >
                      Retry private-image deletion
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="min-h-0 overflow-y-auto">
          {selectedId === null ? (
            <div className="flex h-full items-center justify-center p-8 text-sm text-muted-foreground">
              Select a request to review.
            </div>
          ) : detailQuery.isLoading ? (
            <div className="space-y-4 p-5">
              <div className="h-7 w-48 animate-pulse rounded bg-muted" />
              <div className="h-64 animate-pulse rounded-xl bg-muted" />
            </div>
          ) : detailQuery.isError || !detail ? (
            <div className="p-6 text-sm text-destructive">
              Could not load this request. Refresh the list and try again.
            </div>
          ) : (
            <div className="space-y-5 p-4 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-semibold">{detail.displayName}</h2>
                    <Badge variant={statusVariant(detail.status)}>
                      {statusLabel[detail.status as StatusFilter] ?? detail.status}
                    </Badge>
                  </div>
                  <p className="mt-1 break-all text-xs text-muted-foreground">
                    Account: {detail.uid} · Age {detail.profileAge ?? "unavailable"} ·
                    {" "}DOB {detail.profileBirthDate ?? "unavailable"} · Submitted {formatDate(detail.submittedAt)}
                  </p>
                </div>
                {detail.cleanupPending ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void retryCleanup(detail.id)}
                    disabled={isWorking}
                  >
                    {cleanupMutation.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-2 h-4 w-4" />
                    )}
                    Retry deletion
                  </Button>
                ) : null}
              </div>

              {detail.profileChanged ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    The Dating photos or age changed after submission. Do not
                    approve this request; ask the user to submit again.
                  </span>
                </div>
              ) : null}

              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Private government ID image</h3>
                  {detail.evidenceUrl ? (
                    <a
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                      href={detail.evidenceUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open image <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
                {detail.evidenceUrl && detail.status === "pending" ? (
                  evidenceLoaded ? null : (
                    <p className="text-xs text-muted-foreground">
                      Loading private image. Its review link expires after one minute.
                    </p>
                  )
                ) : (
                  <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                    The private ID image is not available for review.
                  </p>
                )}
                {detail.evidenceUrl && detail.status === "pending" ? (
                  <img
                    src={detail.evidenceUrl}
                    alt={`Private government-ID image from ${detail.displayName}`}
                    referrerPolicy="no-referrer"
                    onLoad={() => setEvidenceLoaded(true)}
                    onError={() => setEvidenceLoaded(false)}
                    className="max-h-[52vh] w-full rounded-xl border bg-muted object-contain"
                  />
                ) : null}
                {detail.status === "pending" && !evidenceLoaded ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void detailQuery.refetch()}
                    disabled={detailQuery.isFetching}
                  >
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Refresh private image link
                  </Button>
                ) : null}
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Current Dating photos</h3>
                {detail.currentPhotos.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {detail.currentPhotos.map((url, index) => (
                      <a
                        key={`${detail.uid}-photo-${index}`}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="group relative block aspect-[3/4] overflow-hidden rounded-xl border bg-muted"
                      >
                        <img
                          src={url}
                          alt={`${detail.displayName}'s Dating photo ${index + 1}`}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute bottom-2 right-2 rounded-full bg-black/60 p-1 text-white opacity-0 group-hover:opacity-100">
                          <ExternalLink className="h-3 w-3" />
                        </span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                    No current Dating photos are available.
                  </p>
                )}
              </section>

              {detail.decisionNote ? (
                <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
                  Previous note: {detail.decisionNote}
                </p>
              ) : null}

              {detail.status === "pending" ? (
                <section className="space-y-3 border-t pt-4">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    Compare the document photo and age with the current profile.
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Do not copy ID numbers or other document details into the review note.
                  </p>
                  <Textarea
                    value={rejectionReason}
                    onChange={(event) => setRejectionReason(event.target.value)}
                    maxLength={240}
                    placeholder="Generic reason shown to the user if you reject"
                    aria-label="Rejection reason"
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      variant="destructive"
                      onClick={() => void decide("reject")}
                      disabled={isWorking || rejectionReason.trim().length < 4}
                    >
                      {decisionMutation.isPending &&
                      decisionMutation.variables?.data.decision === "reject" ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <X className="mr-2 h-4 w-4" />
                      )}
                      Reject
                    </Button>
                    <Button
                      onClick={() => void decide("approve")}
                      disabled={
                        isWorking ||
                        detail.profileChanged ||
                        detail.profileAge === null ||
                        detail.profileAge < 18 ||
                        !evidenceLoaded ||
                        !detail.evidenceUrl
                      }
                    >
                      {decisionMutation.isPending &&
                      decisionMutation.variables?.data.decision === "approve" ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="mr-2 h-4 w-4" />
                      )}
                      Approve review
                    </Button>
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
