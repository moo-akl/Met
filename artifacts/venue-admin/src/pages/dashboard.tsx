import { useState, useMemo, useEffect } from "react";
import { 
  useGetVenueAdminSession,
  getGetVenueAdminSessionQueryKey,
  useDeleteVenueAdminSession,
  useChangeVenueAdminPassword,
  useListVenueApplications,
  getListVenueApplicationsQueryKey,
  useGetVenueApplicationForReview,
  getGetVenueApplicationForReviewQueryKey,
  sendVenueContactRequest,
  sendNewVenueOutreach,
  previewNewVenueOutreach,
  createVenueRegistrationLink,
  useStartVenueApplicationReview,
  useApproveVenueApplication,
  useRejectVenueApplication,
  useRequestVenueApplicationChanges,
  useWithdrawVenueApplicationAsAdmin,
  useAddVenueApplicationNote,
  VenueApplication,
  ListVenueApplicationsParams,
  VenueApplicationQueueCounts,
  VenueApplicationReviewHistoryEntry
} from "@workspace/api-client-react";
import type { VenueOutreachInputTemplate, VenueOutreachTemplatePreview } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { format } from "date-fns";
import { 
  Check, 
  X, 
  LogOut, 
  MapPin, 
  FileText, 
  Building2, 
  AlertCircle, 
  Clock,
  ExternalLink,
  ChevronRight,
  Filter,
  Search,
  MessageSquare,
  Shield,
  History,
  Info,
  Edit3,
  CornerDownLeft,
  XCircle,
  RefreshCw,
  KeyRound,
  Mail,
  Trash2,
  Send,
  CheckCircle2,
  Users,
  ArrowLeft,
  UserCheck,
  Flag,
  Plus,
  Loader2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import VenueInviteDialog from "@/components/VenueInviteDialog";
import VenueOutreachHistoryPanel from "@/components/VenueOutreachHistoryPanel";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import AgentsPanel from "@/components/AgentsPanel";
import ContentReportsPanel from "@/components/ContentReportsPanel";
import DatingVerificationAdminPanel from "@/components/DatingVerificationAdminPanel";
import AdminManagedVenuePanel from "@/components/AdminManagedVenuePanel";
import { OpenStreetMapAttractionImportDialog } from "@/components/OpenStreetMapAttractionImportDialog";
import VenueActivationPolicyPanel from "@/components/VenueActivationPolicyPanel";
import VenueIntroProfilesPanel from "@/components/VenueIntroProfilesPanel";
import VenueRegistrationDraftsDialog from "@/components/VenueRegistrationDraftsDialog";

function isApiError(error: unknown): error is Error & { status: number, data: unknown } {
  return error instanceof Error && 'status' in error;
}

type ListStatus = "queue" | "all" | "draft" | "submitted" | "under_review" | "changes_requested" | "rejected" | "resubmitted" | "approved" | "withdrawn" | "expired";
type VenueSearchPlace = {
  placeId: string;
  placeName: string;
  address: string | null;
  category: string | null;
  lat: number;
  lng: number;
};

function StatusBadge({ status, label }: { status: string, label: string }) {
  const statusConfig: Record<string, { bg: string, text: string, border: string }> = {
    submitted: { bg: "bg-amber-100 dark:bg-amber-900/30", text: "text-amber-800 dark:text-amber-300", border: "border-amber-200 dark:border-amber-800" },
    resubmitted: { bg: "bg-amber-100 dark:bg-amber-900/30", text: "text-amber-800 dark:text-amber-300", border: "border-amber-200 dark:border-amber-800" },
    under_review: { bg: "bg-blue-100 dark:bg-blue-900/30", text: "text-blue-800 dark:text-blue-300", border: "border-blue-200 dark:border-blue-800" },
    changes_requested: { bg: "bg-purple-100 dark:bg-purple-900/30", text: "text-purple-800 dark:text-purple-300", border: "border-purple-200 dark:border-purple-800" },
    approved: { bg: "bg-emerald-100 dark:bg-emerald-900/30", text: "text-emerald-800 dark:text-emerald-300", border: "border-emerald-200 dark:border-emerald-800" },
    rejected: { bg: "bg-red-100 dark:bg-red-900/30", text: "text-red-800 dark:text-red-300", border: "border-red-200 dark:border-red-800" },
    withdrawn: { bg: "bg-slate-100 dark:bg-slate-800", text: "text-slate-600 dark:text-slate-400", border: "border-slate-200 dark:border-slate-700" },
    expired: { bg: "bg-slate-100 dark:bg-slate-800", text: "text-slate-600 dark:text-slate-400", border: "border-slate-200 dark:border-slate-700" },
    draft: { bg: "bg-slate-100 dark:bg-slate-800", text: "text-slate-600 dark:text-slate-400", border: "border-slate-200 dark:border-slate-700" },
  };

  const config = statusConfig[status] || statusConfig.draft;

  return (
    <Badge variant="outline" className={`${config.bg} ${config.text} ${config.border} shrink-0 text-[10px] uppercase tracking-wider font-semibold py-0.5 px-2`}>
      {label}
    </Badge>
  );
}

function getGoogleMapsUrl(application: VenueApplication): string {
  const hasCoordinates = application.lat != null && application.lng != null;
  const hasPlaceId = application.placeId.trim().length > 0;
  const query = hasPlaceId
    ? application.placeName || application.businessName
    : hasCoordinates
      ? `${application.lat},${application.lng}`
      : application.placeName || application.businessName;
  const params = new URLSearchParams({
    api: "1",
    query,
  });

  if (hasPlaceId) {
    params.set("query_place_id", application.placeId);
  }

  return `https://www.google.com/maps/search/?${params.toString()}`;
}

export default function Dashboard() {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  
  const [selectedAppId, setSelectedAppId] = useState<number | null>(null);
  const [filterStatus, setFilterStatus] = useState<ListStatus>("queue");
  const [filterSource, setFilterSource] = useState<"all" | "mobile" | "web" | "agent" | "admin">("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  
  // Dialog states
  const [decisionDialog, setDecisionDialog] = useState<"approve" | "reject" | "changes" | "withdraw" | "note" | null>(null);
  const [applicantMessage, setApplicantMessage] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [regLinkResult, setRegLinkResult] = useState<{
    token: string;
    expiresAt: string;
    appId: number;
    emailSent: boolean;
    emailRequested: boolean;
    emailTemplate: "registration" | "registration_with_video";
    emailError: "not_configured" | "auth_failed" | "gmail_connection_failed" | "delivery_failed" | null;
    contactEmail: string | null;
  } | null>(null);
  const [regLinkLoading, setRegLinkLoading] = useState(false);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [inviteSending, setInviteSending] = useState(false);
  const [outreachOpen, setOutreachOpen] = useState(false);
  const [outreachName, setOutreachName] = useState("");
  const [outreachEmail, setOutreachEmail] = useState("");
  const [outreachPlaceQuery, setOutreachPlaceQuery] = useState("");
  const [outreachPlaceResults, setOutreachPlaceResults] = useState<VenueSearchPlace[]>([]);
  const [outreachSelectedPlace, setOutreachSelectedPlace] = useState<VenueSearchPlace | null>(null);
  const [outreachPlaceSearching, setOutreachPlaceSearching] = useState(false);
  const [outreachPlaceSearchError, setOutreachPlaceSearchError] = useState("");
  const [outreachTemplate, setOutreachTemplate] = useState<VenueOutreachInputTemplate>("contact_request");
  const [outreachTemplates, setOutreachTemplates] = useState<VenueOutreachTemplatePreview[]>([]);
  const [outreachPreviewName, setOutreachPreviewName] = useState("");
  const [outreachPreviewError, setOutreachPreviewError] = useState("");
  const [outreachSending, setOutreachSending] = useState(false);
  const [outreachError, setOutreachError] = useState("");
  const [managerUpdatesOpen, setManagerUpdatesOpen] = useState(false);
  const [managerUpdateAudienceCount, setManagerUpdateAudienceCount] = useState<number | null>(null);
  const [managerUpdateRegisteredManagerCount, setManagerUpdateRegisteredManagerCount] = useState<number | null>(null);
  const [managerUpdateContactedProspectCount, setManagerUpdateContactedProspectCount] = useState<number | null>(null);
  const [managerUpdateAudienceLoading, setManagerUpdateAudienceLoading] = useState(false);
  const [managerUpdateAudienceError, setManagerUpdateAudienceError] = useState("");
  const [managerUpdatePreview, setManagerUpdatePreview] = useState<VenueOutreachTemplatePreview | null>(null);
  const [managerProspectUpdatePreview, setManagerProspectUpdatePreview] = useState<VenueOutreachTemplatePreview | null>(null);
  const [managerUpdateRefreshKey, setManagerUpdateRefreshKey] = useState(0);
  const [managerUpdateConfirmed, setManagerUpdateConfirmed] = useState(false);
  const [managerUpdateSending, setManagerUpdateSending] = useState(false);
  const [managerUpdateSendError, setManagerUpdateSendError] = useState("");
  const [inviteTarget, setInviteTarget] = useState<VenueApplication | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [osmAttractionImportOpen, setOsmAttractionImportOpen] = useState(false);
  const [venueQuery, setVenueQuery] = useState("");
  const [venueResults, setVenueResults] = useState<VenueSearchPlace[]>([]);
  const [selectedVenue, setSelectedVenue] = useState<VenueSearchPlace | null>(null);
  const [quickBusinessName, setQuickBusinessName] = useState("");
  const [quickOwnerName, setQuickOwnerName] = useState("");
  const [quickOwnerEmail, setQuickOwnerEmail] = useState("");
  const [quickManagementMode, setQuickManagementMode] = useState<"invite_owner" | "admin">("invite_owner");
  const [quickAddStep, setQuickAddStep] = useState<1 | 2>(1);
  const [venueSearching, setVenueSearching] = useState(false);
  const [quickAdding, setQuickAdding] = useState(false);

  useEffect(() => {
    if (!outreachOpen) return;
    const businessName = outreachName.trim() || "your venue";
    let cancelled = false;
    setOutreachPreviewError("");
    const timeout = window.setTimeout(async () => {
      try {
        const result = await previewNewVenueOutreach({ businessName });
        if (!cancelled) {
          setOutreachTemplates(result.templates);
          setOutreachPreviewName(businessName);
        }
      } catch {
        if (!cancelled) {
          setOutreachPreviewName("");
          setOutreachPreviewError("Could not load the email preview. Please try again.");
        }
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [outreachOpen, outreachName]);

  useEffect(() => {
    if (!managerUpdatesOpen) return;
    let cancelled = false;
    setManagerUpdateAudienceLoading(true);
    setManagerUpdateAudienceCount(null);
    setManagerUpdateRegisteredManagerCount(null);
    setManagerUpdateContactedProspectCount(null);
    setManagerUpdateAudienceError("");
    setManagerUpdatePreview(null);
    setManagerProspectUpdatePreview(null);
    setManagerUpdateConfirmed(false);
    setManagerUpdateSendError("");

    void Promise.all([
      fetch("/api/admin/venue-owner/outreach/manager-updates/audience", { credentials: "include" }),
      previewNewVenueOutreach({ businessName: "your venue" }),
    ]).then(async ([audienceResponse, preview]) => {
      const audience = await audienceResponse.json().catch(() => ({})) as {
        recipientCount?: number;
        registeredManagerCount?: number;
        contactedProspectCount?: number;
        message?: string;
      };
      if (!audienceResponse.ok) {
        throw new Error(audience.message ?? "Could not load the active venue manager audience.");
      }
      if (
        typeof audience.recipientCount !== "number" ||
        typeof audience.registeredManagerCount !== "number" ||
        typeof audience.contactedProspectCount !== "number"
      ) {
        throw new Error("The server returned an invalid audience count.");
      }
      if (cancelled) return;
      setManagerUpdateAudienceCount(audience.recipientCount);
      setManagerUpdateRegisteredManagerCount(audience.registeredManagerCount);
      setManagerUpdateContactedProspectCount(audience.contactedProspectCount);
      const latestUpdatesPreview = preview.templates.find((template) => template.id === "latest_updates");
      const prospectPreview = preview.templates.find((template) => template.id === "latest_updates_prospect");
      if (!latestUpdatesPreview || !prospectPreview) {
        throw new Error("One of the latest-updates email templates is unavailable.");
      }
      setManagerUpdatePreview(latestUpdatesPreview);
      setManagerProspectUpdatePreview(prospectPreview);
    }).catch((error: unknown) => {
      if (!cancelled) {
        setManagerUpdateAudienceError(
          error instanceof Error ? error.message : "Could not load the latest-updates email.",
        );
      }
    }).finally(() => {
      if (!cancelled) setManagerUpdateAudienceLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [managerUpdatesOpen, managerUpdateRefreshKey]);

  const currentOutreachName = outreachName.trim() || "your venue";
  const selectedOutreachPreview = outreachPreviewName === currentOutreachName
    ? outreachTemplates.find((template) => template.id === outreachTemplate)
    : undefined;

  // Sales-agent management
  const [adminView, setAdminView] = useState<
    | "applications"
    | "agents"
    | "content-reports"
    | "dating-photo-verification"
    | "outreach-history"
    | "intro-profiles"
  >("applications");
  const [outreachHistorySearch, setOutreachHistorySearch] = useState("");
  const [registrationDraftDialogOpen, setRegistrationDraftDialogOpen] = useState(false);
  const [assignAgentOpen, setAssignAgentOpen] = useState(false);
  const [assignableAgents, setAssignableAgents] = useState<Array<{ id: number; displayName: string; email: string }>>([]);
  const [loadingAssignableAgents, setLoadingAssignableAgents] = useState(false);
  const [localAssignedAgentId, setLocalAssignedAgentId] = useState<number | null>(null);
  const [savingAssignment, setSavingAssignment] = useState(false);

  const handleApiError = (error: unknown, fallbackMessage: string) => {
    if (isApiError(error)) {
      if (error.status === 401) {
        queryClient.setQueryData(getGetVenueAdminSessionQueryKey(), { authenticated: false, expiresAt: "" });
        queryClient.invalidateQueries({ queryKey: getGetVenueAdminSessionQueryKey() });
        toast({ variant: "destructive", title: "Session Expired", description: "Your session has expired. Please log in again." });
        setLocation("/");
        return;
      }
      if (error.status === 409) {
        const body = error.data as { message: string, currentStatus?: string } | null;
        toast({ 
          variant: "destructive", 
          title: "Conflict", 
          description: body?.message || "The application status has changed."
        });
        queryClient.invalidateQueries({ queryKey: getListVenueApplicationsQueryKey(listParams) });
        if (selectedAppId) {
          queryClient.invalidateQueries({ queryKey: getGetVenueApplicationForReviewQueryKey(selectedAppId) });
        }
        setDecisionDialog(null);
        return;
      }
      toast({ variant: "destructive", title: "Error", description: error.message || fallbackMessage });
    } else {
      toast({ variant: "destructive", title: "Error", description: fallbackMessage });
    }
  };

  const resetQuickAdd = () => {
    setVenueQuery("");
    setVenueResults([]);
    setSelectedVenue(null);
    setQuickBusinessName("");
    setQuickOwnerName("");
    setQuickOwnerEmail("");
    setQuickManagementMode("invite_owner");
    setQuickAddStep(1);
  };

  const resetOutreachPlaceSearch = () => {
    setOutreachPlaceQuery("");
    setOutreachPlaceResults([]);
    setOutreachSelectedPlace(null);
    setOutreachPlaceSearchError("");
  };

  const searchOutreachPlaces = async () => {
    const query = outreachPlaceQuery.trim();
    if (query.length < 2 || outreachPlaceSearching) return;
    setOutreachPlaceSearching(true);
    setOutreachPlaceSearchError("");
    setOutreachPlaceResults([]);
    try {
      const response = await fetch(
        `/api/admin/venue-owner/places/search?query=${encodeURIComponent(query)}`,
        { credentials: "include" },
      );
      const data = await response.json().catch(() => ({})) as {
        places?: VenueSearchPlace[];
        message?: string;
      };
      if (!response.ok) throw new Error(data.message ?? "Venue search failed.");
      setOutreachPlaceResults(data.places ?? []);
    } catch (error) {
      setOutreachPlaceSearchError(
        error instanceof Error ? error.message : "Venue search failed. Please try again.",
      );
    } finally {
      setOutreachPlaceSearching(false);
    }
  };

  const searchVenues = async () => {
    if (venueQuery.trim().length < 2) return;
    setVenueSearching(true);
    try {
      const res = await fetch(`/api/admin/venue-owner/places/search?query=${encodeURIComponent(venueQuery.trim())}`, {
        credentials: "include",
      });
      const data = await res.json().catch(() => ({})) as { places?: VenueSearchPlace[]; message?: string };
      if (!res.ok) throw new Error(data.message ?? "Venue search failed.");
      setVenueResults(data.places ?? []);
    } catch (error) {
      toast({ variant: "destructive", title: "Search failed", description: (error as Error).message });
    } finally {
      setVenueSearching(false);
    }
  };

  const addVenue = async () => {
    if (!selectedVenue) return;
    const mode = quickManagementMode;
    const inviteEmail = quickOwnerEmail.trim();
    setQuickAdding(true);
    try {
      const res = await fetch("/api/admin/venue-owner/venues", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...selectedVenue,
          businessName: quickBusinessName.trim(),
          managementMode: mode,
          ...(mode === "invite_owner" ? {
            contactName: quickOwnerName.trim(),
            contactEmail: inviteEmail,
          } : {}),
        }),
      });
      const data = await res.json().catch(() => ({})) as {
        message?: string;
        emailSent?: boolean;
        emailError?: string | null;
        profile?: { id: number };
      };
      if (!res.ok) throw new Error(data.message ?? "Could not add this venue.");
      await queryClient.invalidateQueries({ queryKey: getListVenueApplicationsQueryKey(listParams) });
      setFilterStatus("approved");
      if (data.profile?.id) setSelectedAppId(data.profile.id);
      setQuickAddOpen(false);
      resetQuickAdd();
      toast({
        title: "Venue added to the map",
        description: mode === "admin"
          ? "No owner was invited. Open this venue to manage its public listing in Venue Admin."
          : data.emailSent
            ? `Owner invitation sent to ${inviteEmail}.`
            : "The venue is live, but the invitation could not be sent. Open the venue and retry the email.",
        variant: mode === "admin" || data.emailSent ? "default" : "destructive",
      });
    } catch (error) {
      toast({ variant: "destructive", title: "Venue not added", description: (error as Error).message });
    } finally {
      setQuickAdding(false);
    }
  };

  // ── Sales-agent management helpers ─────────────────────────────────────────
  const loadAssignableAgents = async () => {
    if (loadingAssignableAgents || assignableAgents.length > 0) return;
    setLoadingAssignableAgents(true);
    try {
      const res = await fetch("/api/admin/venue-owner/agents", { credentials: "include" });
      if (res.ok) {
        const data = (await res.json()) as {
          agents: Array<{ id: number; displayName: string; email: string; isActive: boolean }>;
        };
        setAssignableAgents(data.agents.filter((a) => a.isActive));
      }
    } finally {
      setLoadingAssignableAgents(false);
    }
  };

  const handleAssignAgent = async (agentId: number | null) => {
    if (!selectedAppId) return;
    setSavingAssignment(true);
    try {
      const res = await fetch(`/api/admin/venue-owner/applications/${selectedAppId}/assign-agent`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ agentId }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(errBody.message ?? "Failed to update assignment");
      }
      setLocalAssignedAgentId(agentId);
      setAssignAgentOpen(false);
      toast({
        title: agentId ? "Agent assigned" : "Agent removed",
        description: agentId
          ? "Venue has been assigned to the agent."
          : "Venue is now unassigned.",
      });
    } catch (err) {
      toast({ variant: "destructive", title: "Error", description: (err as Error).message });
    } finally {
      setSavingAssignment(false);
    }
  };

  // Queries
  const listParams = useMemo(() => {
    const params: ListVenueApplicationsParams = { status: filterStatus };
    if (fromDate) params.from = new Date(`${fromDate}T00:00:00`).toISOString();
    if (toDate) {
      const end = new Date(`${toDate}T00:00:00`);
      end.setDate(end.getDate() + 1);
      params.to = end.toISOString();
    }
    if (search.trim()) params.search = search.trim();
    if (filterSource !== "all") params.source = filterSource;
    return params;
  }, [filterStatus, filterSource, fromDate, toDate, search]);
  
  const { data: listData, isLoading: isLoadingApps, isError: isAppsError, error: appsError, refetch: refetchApplications, isFetching: isFetchingApps } = useListVenueApplications(
    listParams,
    {
      query: {
        queryKey: getListVenueApplicationsQueryKey(listParams),
        refetchInterval: 20_000,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
      }
    }
  );

  const applications = listData?.applications ?? [];
  const counts = listData?.counts ?? {};
  const hasActiveFilters = filterStatus !== "queue" || Boolean(fromDate || toDate || search.trim()) || filterSource !== "all";
  const resetFilters = () => {
    setFilterStatus("queue");
    setFilterSource("all");
    setFromDate("");
    setToDate("");
    setSearch("");
    setSelectedAppId(null);
  };

  const { data: detailData, isLoading: isLoadingDetail } = useGetVenueApplicationForReview(
    selectedAppId as number,
    {
      query: {
        enabled: !!selectedAppId,
        queryKey: getGetVenueApplicationForReviewQueryKey(selectedAppId as number)
      }
    }
  );

  const selectedApp = detailData?.application;
  const adminManaged = selectedApp?.applicationStatus === "approved" &&
    selectedApp.ownerUid.startsWith("admin-managed:") &&
    selectedApp.applicationSource === "admin";
  const history = detailData?.history ?? [];

  // Sync the locally-tracked assigned-agent whenever the selected application changes.
  useEffect(() => {
    setLocalAssignedAgentId(
      ((selectedApp ?? {}) as Record<string, unknown>).assignedAgentId as number | null ?? null,
    );
  }, [selectedApp]);

  const isActionable = selectedApp?.applicationStatus === "submitted" || 
                       selectedApp?.applicationStatus === "under_review" || 
                       selectedApp?.applicationStatus === "resubmitted" ||
                       selectedApp?.applicationStatus === "changes_requested";
  // Statuses from which the API permits an administrative withdrawal.
  const canWithdraw = isActionable;

  // Mutations
  const logout = useDeleteVenueAdminSession({
    mutation: {
      onSuccess: () => {
        queryClient.setQueryData(getGetVenueAdminSessionQueryKey(), { authenticated: false, expiresAt: "" });
        queryClient.invalidateQueries({ queryKey: getGetVenueAdminSessionQueryKey() });
        setLocation("/");
      }
    }
  });
  const changePassword = useChangeVenueAdminPassword({
    mutation: {
      onSuccess: () => {
        setCurrentPassword("");
        setNewPassword("");
        setPasswordDialogOpen(false);
        queryClient.invalidateQueries({ queryKey: getGetVenueAdminSessionQueryKey() });
        toast({ title: "Password changed", description: "Other active sessions have been signed out." });
      },
      onError: (error) => handleApiError(error, "Unable to change password."),
    },
  });

  const invalidateAndClose = () => {
    queryClient.invalidateQueries({ queryKey: getListVenueApplicationsQueryKey(listParams) });
    if (selectedAppId) {
      queryClient.invalidateQueries({ queryKey: getGetVenueApplicationForReviewQueryKey(selectedAppId) });
    }
    setDecisionDialog(null);
    setApplicantMessage("");
    setInternalNote("");
  };

  const startReview = useStartVenueApplicationReview({
    mutation: {
      onSuccess: () => invalidateAndClose(),
      onError: (e) => handleApiError(e, "Failed to start review.")
    }
  });

  const approveApp = useApproveVenueApplication({
    mutation: {
      onSuccess: () => {
        toast({ title: "Approved", description: "Venue application approved successfully." });
        invalidateAndClose();
      },
      onError: (e) => handleApiError(e, "Failed to approve application.")
    }
  });

  const rejectApp = useRejectVenueApplication({
    mutation: {
      onSuccess: () => {
        toast({ title: "Rejected", description: "Venue application rejected." });
        invalidateAndClose();
      },
      onError: (e) => handleApiError(e, "Failed to reject application.")
    }
  });

  const requestChanges = useRequestVenueApplicationChanges({
    mutation: {
      onSuccess: () => {
        toast({ title: "Changes Requested", description: "Applicant notified to make changes." });
        invalidateAndClose();
      },
      onError: (e) => handleApiError(e, "Failed to request changes.")
    }
  });

  const withdrawApp = useWithdrawVenueApplicationAsAdmin({
    mutation: {
      onSuccess: () => {
        toast({ title: "Withdrawn", description: "Application administratively withdrawn." });
        invalidateAndClose();
      },
      onError: (e) => handleApiError(e, "Failed to withdraw application.")
    }
  });

  const addNote = useAddVenueApplicationNote({
    mutation: {
      onSuccess: () => {
        toast({ title: "Note Added", description: "Internal note saved." });
        invalidateAndClose();
      },
      onError: (e) => handleApiError(e, "Failed to add note.")
    }
  });

  const handleLogout = () => logout.mutate();

  const handleStartReview = () => {
    if (!selectedApp) return;
    startReview.mutate({ id: selectedApp.id, data: {} });
  };

  const submitDecision = () => {
    if (!selectedApp) return;

    const payloadBase = {
      internalNote: internalNote.trim() || undefined,
      expectedStatus: selectedApp.applicationStatus
    };

    switch (decisionDialog) {
      case "approve":
        approveApp.mutate({ id: selectedApp.id, data: payloadBase });
        break;
      case "reject":
        rejectApp.mutate({ 
          id: selectedApp.id, 
          data: { ...payloadBase, reason: applicantMessage.trim() } 
        });
        break;
      case "changes":
        requestChanges.mutate({ 
          id: selectedApp.id, 
          data: { ...payloadBase, message: applicantMessage.trim() } 
        });
        break;
      case "withdraw":
        withdrawApp.mutate({ 
          id: selectedApp.id, 
          data: { ...payloadBase, reason: applicantMessage.trim() } 
        });
        break;
      case "note":
        addNote.mutate({ 
          id: selectedApp.id, 
          data: { internalNote: internalNote.trim() } 
        });
        break;
    }
  };

  const openDecision = (type: "approve" | "reject" | "changes" | "withdraw" | "note") => {
    setDecisionDialog(type);
    setApplicantMessage("");
    setInternalNote("");
  };

  async function deleteVenue(appId: number, businessName: string) {
    setDeleteLoading(true);
    try {
      const res = await fetch(`/api/admin/venue-owner/venues/${appId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { message?: string };
        toast({ title: "Error", description: err.message ?? "Failed to delete venue.", variant: "destructive" });
        return;
      }
      toast({ title: "Venue deleted", description: `${businessName} has been permanently deleted.` });
      setDeleteDialogOpen(false);
      setDeleteConfirmName("");
      setSelectedAppId(null);
      queryClient.invalidateQueries({ queryKey: getListVenueApplicationsQueryKey(listParams) });
    } catch {
      toast({ title: "Error", description: "Failed to delete venue.", variant: "destructive" });
    } finally {
      setDeleteLoading(false);
    }
  }

  async function generateRegistrationLink(
    appId: number,
    sendEmail = false,
    recipientEmail?: string,
    emailTemplate: "registration" | "registration_with_video" = "registration",
  ) {
    setRegLinkLoading(true);
    try {
      const res = await fetch(`/api/admin/venue-owner/applications/${appId}/registration-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ sendEmail, template: emailTemplate, ...(recipientEmail ? { recipientEmail } : {}) }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { message?: string };
        toast({ title: "Error", description: err.message ?? "Failed to generate link.", variant: "destructive" });
        return;
      }
      const data = await res.json() as {
        token: string;
        expiresAt: string;
        emailSent: boolean;
        emailError?: "not_configured" | "auth_failed" | "gmail_connection_failed" | "delivery_failed" | null;
        contactEmail: string | null;
      };
      setRegLinkResult({ ...data, emailError: data.emailError ?? null, emailRequested: sendEmail, emailTemplate, appId });
      if (sendEmail && data.emailSent) {
        toast({ title: "Link sent", description: `Setup email sent to ${data.contactEmail}.` });
      } else if (sendEmail && !data.emailSent) {
        toast({
          title: "Email not sent",
          description: data.emailError === "gmail_connection_failed"
            ? "Reconnect the sender Gmail account, then retry below."
            : data.emailError === "auth_failed"
            ? "The sender Gmail account rejected the login. Reconnect Gmail, then check Sent before retrying."
            : "The email could not be sent. Check the connected Gmail account, then retry below.",
          variant: "destructive",
        });
      }
    } catch {
      toast({ title: "Error", description: "Failed to generate registration link.", variant: "destructive" });
    } finally {
      setRegLinkLoading(false);
    }
  }

  async function sendVenueInvite(values: { recipientEmail: string; template: "contact_request" | "registration" | "registration_with_video" }) {
    if (!inviteTarget) throw new Error("Select an approved venue before sending.");
    const appId = inviteTarget.id;
    setInviteSending(true);
    try {
      if (values.template === "contact_request") {
        await sendVenueContactRequest(appId, { recipientEmail: values.recipientEmail });
        toast({ title: "Introduction sent", description: `Asked ${values.recipientEmail} for the venue's management contact.` });
      } else {
        const emailTemplate = values.template === "registration_with_video"
          ? "registration_with_video"
          : "registration";
        const result = await createVenueRegistrationLink(appId, {
          recipientEmail: values.recipientEmail,
          sendEmail: true,
          template: emailTemplate,
        });
        setRegLinkResult({
          token: result.token,
          expiresAt: result.expiresAt,
          emailSent: result.emailSent,
          emailRequested: true,
          emailTemplate,
          emailError: result.emailError ?? null,
          contactEmail: result.contactEmail,
          appId,
        });
        if (!result.emailSent) {
          throw new Error("Delivery could not be confirmed. Check the connected Gmail Sent folder before trying again. The link is available in Portal Access for manual sharing.");
        }
        toast({ title: "Invitation sent", description: `Registration link sent to ${result.contactEmail}.` });
      }
      await queryClient.invalidateQueries({ queryKey: getGetVenueApplicationForReviewQueryKey(appId) });
    } finally {
      setInviteSending(false);
    }
  }

  async function sendManagerUpdates() {
    if (
      managerUpdateSending ||
      !managerUpdateConfirmed ||
      managerUpdateAudienceCount === null ||
      managerUpdateRegisteredManagerCount === null ||
      managerUpdateContactedProspectCount === null ||
      managerUpdateAudienceCount < 1
    ) return;

    setManagerUpdateSending(true);
    setManagerUpdateSendError("");
    try {
      const response = await fetch("/api/admin/venue-owner/outreach/manager-updates/send", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template: "latest_updates",
          expectedRecipientCount: managerUpdateAudienceCount,
          expectedRegisteredManagerCount: managerUpdateRegisteredManagerCount,
          expectedContactedProspectCount: managerUpdateContactedProspectCount,
          confirm: true,
        }),
      });
      const result = await response.json().catch(() => ({})) as {
        message?: string;
        recipientCount?: number;
        registeredManagerCount?: number;
        contactedProspectCount?: number;
        sentCount?: number;
        deliveryUncertainCount?: number;
        notAttemptedCount?: number;
        stoppedReason?: "delivery_uncertain" | "audit_log_failed" | "preparation_failed" | null;
      };
      if (!response.ok) {
        setManagerUpdateConfirmed(false);
        setManagerUpdateSendError(
          result.message ?? "The announcement could not be sent. Refresh the audience before trying again.",
        );
        return;
      }
      if (result.stoppedReason) {
        const stopMessage = result.stoppedReason === "delivery_uncertain"
          ? "One email’s delivery could not be confirmed. Check Gmail Sent before retrying."
          : result.stoppedReason === "preparation_failed"
            ? "A personalized QR poster pack could not be prepared. No email was sent to that recipient."
            : "Sending stopped because the system could not record the next email in its audit history.";
        setManagerUpdateConfirmed(false);
        setManagerUpdateSendError(
          `${stopMessage} Confirmed sent: ${result.sentCount ?? 0} of ${result.recipientCount ?? managerUpdateAudienceCount}. Not attempted: ${result.notAttemptedCount ?? 0}.`,
        );
        return;
      }
      toast({
        title: "Latest updates sent",
        description: `Sent ${result.sentCount ?? 0} email${result.sentCount === 1 ? "" : "s"}: ${result.registeredManagerCount ?? managerUpdateRegisteredManagerCount ?? 0} active managers and ${result.contactedProspectCount ?? managerUpdateContactedProspectCount ?? 0} previously contacted prospects.`,
      });
      setManagerUpdatesOpen(false);
      setManagerUpdateConfirmed(false);
    } catch {
      setManagerUpdateConfirmed(false);
      setManagerUpdateSendError("Delivery could not be confirmed. Check Gmail Sent before trying again.");
    } finally {
      setManagerUpdateSending(false);
    }
  }

  const isMessageRequired = decisionDialog === "reject" || decisionDialog === "changes" || decisionDialog === "withdraw";
  const isInternalNoteRequired = decisionDialog === "note";
  
  const canSubmitDecision = () => {
    if (isMessageRequired && applicantMessage.trim().length < 3) return false;
    if (isInternalNoteRequired && internalNote.trim().length < 1) return false;
    return true;
  };

  const isPending = approveApp.isPending || rejectApp.isPending || requestChanges.isPending || withdrawApp.isPending || addNote.isPending || startReview.isPending;

  if (isAppsError) {
    // Handle global 401 specifically from the list query just in case AuthGuard missed it
    if (isApiError(appsError) && appsError.status === 401) {
      queryClient.setQueryData(getGetVenueAdminSessionQueryKey(), { authenticated: false, expiresAt: "" });
      queryClient.invalidateQueries({ queryKey: getGetVenueAdminSessionQueryKey() });
      setLocation("/");
      return null;
    }
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-center bg-background min-h-[100dvh]">
        <div className="max-w-md">
          <AlertCircle className="w-12 h-12 text-destructive mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2 text-foreground">Workspace Error</h2>
          <p className="text-muted-foreground mb-6">{(isApiError(appsError) ? appsError.message : "") || "Failed to load applications."}</p>
          <Button onClick={() => queryClient.invalidateQueries({ queryKey: getListVenueApplicationsQueryKey(listParams) })}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] bg-background text-foreground overflow-hidden font-sans relative">
      <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>
              Use at least 12 characters with upper-case, lower-case, and a number. Changing it signs out other active sessions.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="current-password">Current password</Label>
              <Input id="current-password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-password">New password</Label>
              <Input id="new-password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPasswordDialogOpen(false)}>Cancel</Button>
            <Button
              disabled={changePassword.isPending || !currentPassword || !newPassword}
              onClick={() => changePassword.mutate({ data: { currentPassword, newPassword } })}
            >
              {changePassword.isPending ? "Saving…" : "Change password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Assign Agent Dialog */}
      <Dialog open={assignAgentOpen} onOpenChange={setAssignAgentOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-primary" />Assign Sales Agent
            </DialogTitle>
            <DialogDescription>
              Choose which sales agent is responsible for this venue application.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-2">
            {loadingAssignableAgents ? (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full rounded-lg" />
                <Skeleton className="h-12 w-full rounded-lg" />
                <Skeleton className="h-12 w-full rounded-lg" />
              </div>
            ) : (
              <>
                <button
                  onClick={() => void handleAssignAgent(null)}
                  disabled={savingAssignment || localAssignedAgentId === null}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border text-sm transition-colors ${
                    localAssignedAgentId === null
                      ? "border-primary/40 bg-primary/5"
                      : "border-border hover:border-primary/30 hover:bg-muted/30"
                  }`}
                >
                  <span className="text-muted-foreground italic">None (unassigned)</span>
                  {localAssignedAgentId === null && (
                    <Check className="w-3.5 h-3.5 text-primary inline-block ml-2" />
                  )}
                </button>
                {assignableAgents.map((agent) => (
                  <button
                    key={agent.id}
                    onClick={() => void handleAssignAgent(agent.id)}
                    disabled={savingAssignment}
                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                      localAssignedAgentId === agent.id
                        ? "border-primary/40 bg-primary/5"
                        : "border-border hover:border-primary/30 hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-bold shrink-0">
                        {agent.displayName.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{agent.displayName}</p>
                        <p className="text-xs text-muted-foreground truncate">{agent.email}</p>
                      </div>
                      {localAssignedAgentId === agent.id && (
                        <Check className="w-4 h-4 text-primary shrink-0" />
                      )}
                    </div>
                  </button>
                ))}
                {assignableAgents.length === 0 && !loadingAssignableAgents && (
                  <p className="text-sm text-muted-foreground text-center py-6 italic">
                    No active agents. Create one in the Agents panel first.
                  </p>
                )}
              </>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAssignAgentOpen(false)}
              disabled={savingAssignment}
            >
              {savingAssignment ? "Saving…" : "Close"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={quickAddOpen}
        onOpenChange={(open) => {
          if (quickAdding) return;
          setQuickAddOpen(open);
          if (!open) resetQuickAdd();
        }}
      >
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-primary" />
              {quickAddStep === 1 ? "Find the venue" : "Choose who manages this venue"}
            </DialogTitle>
            <DialogDescription>
              {quickAddStep === 1
                ? "Search Google Maps and choose the exact location to add."
                : "Confirm the display name, then choose to invite an owner or manage it yourself in Venue Admin."}
            </DialogDescription>
          </DialogHeader>
          {quickAddStep === 1 ? (
            <div className="space-y-4 py-2">
              <div className="flex gap-2">
                <Input
                  autoFocus
                  value={venueQuery}
                  onChange={(event) => setVenueQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void searchVenues();
                  }}
                  placeholder="Venue name and city"
                />
                <Button onClick={() => void searchVenues()} disabled={venueSearching || venueQuery.trim().length < 2}>
                  {venueSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  <span className="sr-only">Search</span>
                </Button>
              </div>
              <ScrollArea className="max-h-[320px]">
                <div className="space-y-2 pr-3">
                  {venueResults.map((venue) => (
                    <button
                      key={venue.placeId}
                      type="button"
                      onClick={() => {
                        setSelectedVenue(venue);
                        setQuickBusinessName(venue.placeName);
                      }}
                      className={`w-full rounded-lg border p-3 text-left transition-colors ${
                        selectedVenue?.placeId === venue.placeId
                          ? "border-primary bg-primary/5"
                          : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex gap-3">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="font-medium text-sm">{venue.placeName}</p>
                          {venue.address && <p className="text-xs text-muted-foreground mt-1">{venue.address}</p>}
                          {venue.category && <p className="text-xs text-primary mt-1">{venue.category}</p>}
                        </div>
                        {selectedVenue?.placeId === venue.placeId && <Check className="ml-auto h-4 w-4 text-primary" />}
                      </div>
                    </button>
                  ))}
                  {!venueSearching && venueResults.length === 0 && venueQuery.trim().length >= 2 && (
                    <p className="py-8 text-center text-sm text-muted-foreground">Search to see matching Google venues.</p>
                  )}
                </div>
              </ScrollArea>
            </div>
          ) : (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border bg-muted/30 p-3">
                <p className="text-sm font-medium">{selectedVenue?.placeName}</p>
                <p className="text-xs text-muted-foreground mt-1">{selectedVenue?.address}</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-business-name">Venue display name</Label>
                <Input id="quick-business-name" value={quickBusinessName} onChange={(e) => setQuickBusinessName(e.target.value)} />
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Who will manage this venue?</legend>
                <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${quickManagementMode === "invite_owner" ? "border-primary bg-primary/5" : "border-border"}`}>
                  <input type="radio" name="quick-management" checked={quickManagementMode === "invite_owner"} onChange={() => setQuickManagementMode("invite_owner")} className="mt-1" />
                  <span><strong className="block text-sm">Invite an owner or manager</strong><span className="text-xs text-muted-foreground">Send a secure Venue Manager setup link by email.</span></span>
                </label>
                <label className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${quickManagementMode === "admin" ? "border-primary bg-primary/5" : "border-border"}`}>
                  <input type="radio" name="quick-management" checked={quickManagementMode === "admin"} onChange={() => setQuickManagementMode("admin")} className="mt-1" />
                  <span><strong className="block text-sm">I’ll manage it in Venue Admin</strong><span className="text-xs text-muted-foreground">Add it now without an owner, manager account, or invitation.</span></span>
                </label>
              </fieldset>
              {quickManagementMode === "invite_owner" && <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="quick-owner-name">Owner or manager name</Label>
                  <Input id="quick-owner-name" value={quickOwnerName} onChange={(e) => setQuickOwnerName(e.target.value)} placeholder="Full name" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="quick-owner-email">Owner email</Label>
                  <Input id="quick-owner-email" type="email" value={quickOwnerEmail} onChange={(e) => setQuickOwnerEmail(e.target.value)} placeholder="owner@example.com" />
                  <p className="text-xs text-muted-foreground">We’ll email a secure setup link. Registration is due 14 days after the first email.</p>
                </div>
              </div>}
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            {quickAddStep === 2 && (
              <Button variant="outline" onClick={() => setQuickAddStep(1)} disabled={quickAdding}>Back</Button>
            )}
            <Button
              onClick={() => {
                if (quickAddStep === 1) setQuickAddStep(2);
                else void addVenue();
              }}
              disabled={
                quickAdding ||
                (quickAddStep === 1
                  ? !selectedVenue
                  : !quickBusinessName.trim() || (quickManagementMode === "invite_owner" && (!quickOwnerName.trim() || !quickOwnerEmail.trim())))
              }
            >
              {quickAdding && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {quickAddStep === 1 ? "Continue" : quickAdding ? "Adding venue…" : quickManagementMode === "admin" ? "Add venue & manage" : "Add venue & send invite"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <OpenStreetMapAttractionImportDialog
        open={osmAttractionImportOpen}
        onOpenChange={setOsmAttractionImportOpen}
        onImported={() => {
          setAdminView("applications");
          setFilterStatus("approved");
          setFilterSource("all");
          void queryClient.invalidateQueries({
            queryKey: getListVenueApplicationsQueryKey(listParams),
          });
        }}
      />

      <Dialog open={outreachOpen} onOpenChange={(open) => {
        if (outreachSending) return;
        setOutreachOpen(open);
        if (!open) {
          setOutreachName("");
          setOutreachEmail("");
          resetOutreachPlaceSearch();
          setOutreachTemplate("contact_request");
          setOutreachError("");
        }
      }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle>
              {outreachTemplate === "latest_updates" ? "Email a venue manager" : "Email a new venue"}
            </DialogTitle>
            <DialogDescription>
              {outreachTemplate === "latest_updates"
                ? "Send the latest product updates to one manager at the email address you enter."
                : "Choose a message to send before adding or approving this venue. Review it below before sending."}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={async (event) => {
            event.preventDefault();
            if (outreachSending) return;
            setOutreachError("");
            setOutreachSending(true);
            try {
              const result = await sendNewVenueOutreach({
                businessName: outreachTemplate === "latest_updates" ? "Venue managers" : outreachName.trim(),
                recipientEmail: outreachEmail.trim(),
                ...(outreachTemplate !== "latest_updates" && outreachSelectedPlace
                  ? { placeId: outreachSelectedPlace.placeId }
                  : {}),
                template: outreachTemplate,
              });
              toast({
                title: outreachTemplate === "preapproval_video_application"
                  ? "Application invitation sent"
                  : outreachTemplate === "latest_updates"
                    ? "Manager update sent"
                    : "Email sent",
                description: `${selectedOutreachPreview?.label ?? "Message"} sent to ${result.recipientEmail}.`,
              });
              setOutreachOpen(false);
              setOutreachName("");
              setOutreachEmail("");
              resetOutreachPlaceSearch();
              setOutreachTemplate("contact_request");
            } catch (error) {
              setOutreachError(
                isApiError(error) && typeof (error.data as { message?: string } | null)?.message === "string"
                  ? (error.data as { message: string }).message
                  : "Delivery could not be confirmed. Check the connected Gmail Sent folder before trying again.",
              );
            } finally {
              setOutreachSending(false);
            }
          }}>
            {outreachTemplate !== "latest_updates" && (
              <div className="space-y-2">
                <Label htmlFor="outreach-venue-name">Venue name</Label>
                <Input
                  id="outreach-venue-name"
                  value={outreachName}
                  onChange={(event) => setOutreachName(event.target.value)}
                  placeholder="Venue name"
                  minLength={2}
                  maxLength={150}
                  required
                  disabled={outreachSending}
                />
              </div>
            )}
            {outreachTemplate !== "latest_updates" && (
              <div className="space-y-2">
                <Label htmlFor="outreach-place-search">Find the venue on Google Maps (optional)</Label>
                <div className="flex gap-2">
                  <Input
                    id="outreach-place-search"
                    data-testid="input-outreach-place-search"
                    value={outreachPlaceQuery}
                    onChange={(event) => {
                      setOutreachPlaceQuery(event.target.value);
                      setOutreachPlaceResults([]);
                      setOutreachSelectedPlace(null);
                      setOutreachPlaceSearchError("");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void searchOutreachPlaces();
                      }
                    }}
                    placeholder="Venue name and city"
                    maxLength={150}
                    disabled={outreachSending || outreachPlaceSearching}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    data-testid="button-search-outreach-venue"
                    onClick={() => void searchOutreachPlaces()}
                    disabled={outreachSending || outreachPlaceSearching || outreachPlaceQuery.trim().length < 2}
                  >
                    {outreachPlaceSearching
                      ? <Loader2 className="h-4 w-4 animate-spin" />
                      : <Search className="h-4 w-4" />}
                    <span className="ml-2">{outreachPlaceSearching ? "Searching…" : "Search"}</span>
                  </Button>
                </div>
                {outreachSelectedPlace && (
                  <div
                    className="rounded-md border border-primary/40 bg-primary/5 p-3"
                    data-testid="selected-outreach-venue"
                  >
                    <p className="text-sm font-medium">Selected: {outreachSelectedPlace.placeName}</p>
                    {outreachSelectedPlace.address && (
                      <p className="mt-1 text-xs text-muted-foreground">{outreachSelectedPlace.address}</p>
                    )}
                    <p className="mt-1 break-all text-xs text-muted-foreground">
                      Google Place ID: {outreachSelectedPlace.placeId}
                    </p>
                  </div>
                )}
                {outreachPlaceSearchError && (
                  <p role="alert" className="text-sm text-destructive" data-testid="error-outreach-place-search">
                    {outreachPlaceSearchError}
                  </p>
                )}
                {outreachPlaceResults.length > 0 && (
                  <ScrollArea className="max-h-56 rounded-md border">
                    <div className="space-y-2 p-2">
                      {outreachPlaceResults.map((place) => (
                        <button
                          key={place.placeId}
                          type="button"
                          data-testid={`button-select-outreach-venue-${place.placeId}`}
                          aria-pressed={outreachSelectedPlace?.placeId === place.placeId}
                          onClick={() => setOutreachSelectedPlace(place)}
                          disabled={outreachSending}
                          className={`w-full rounded-md border p-3 text-left transition-colors ${
                            outreachSelectedPlace?.placeId === place.placeId
                              ? "border-primary bg-primary/5"
                              : "border-border hover:bg-muted/40"
                          }`}
                        >
                          <span className="flex items-start gap-2">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium">{place.placeName}</span>
                              {place.address && (
                                <span className="mt-1 block text-xs text-muted-foreground">{place.address}</span>
                              )}
                              <span className="mt-1 block break-all text-[11px] text-muted-foreground">
                                Place ID: {place.placeId}
                              </span>
                            </span>
                            {outreachSelectedPlace?.placeId === place.placeId && (
                              <Check className="h-4 w-4 shrink-0 text-primary" />
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  </ScrollArea>
                )}
                {!outreachPlaceSearching &&
                  !outreachPlaceSearchError &&
                  outreachPlaceQuery.trim().length >= 2 &&
                  outreachPlaceResults.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Search Google Maps and select the matching location. Place ID is optional.
                    </p>
                  )}
                <p className="text-xs text-muted-foreground">
                  Keeps outreach for this branch together if its contact email changes.
                </p>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="outreach-recipient-email">
                {outreachTemplate === "latest_updates" ? "Manager email" : "Venue email"}
              </Label>
              <Input
                id="outreach-recipient-email"
                type="email"
                value={outreachEmail}
                onChange={(event) => setOutreachEmail(event.target.value)}
                placeholder="hello@venue.com"
                maxLength={255}
                required
                disabled={outreachSending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="outreach-template">Email template</Label>
              <Select value={outreachTemplate} onValueChange={(value) => setOutreachTemplate(value as VenueOutreachInputTemplate)} disabled={outreachSending}>
                <SelectTrigger id="outreach-template">
                  <SelectValue placeholder="Choose a template" />
                </SelectTrigger>
                <SelectContent>
                  {outreachTemplates.map((template) => (
                    <SelectItem key={template.id} value={template.id}>{template.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedOutreachPreview && (
                <p className="text-xs text-muted-foreground">{selectedOutreachPreview.description}</p>
              )}
            </div>
            <div className="space-y-2 rounded-lg border bg-muted/20 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Email preview</p>
              {selectedOutreachPreview ? (
                <>
                  <p className="text-sm"><span className="font-medium">Subject:</span> {selectedOutreachPreview.subject}</p>
                  <div className="max-h-52 overflow-y-auto whitespace-pre-wrap border-t pt-3 text-sm leading-relaxed">
                    {selectedOutreachPreview.text}
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">{outreachPreviewError || "Loading preview…"}</p>
              )}
            </div>
            {outreachTemplate === "latest_updates" ? (
              <p className="text-sm text-muted-foreground">
                This sends one copy to an email linked to an active Venue Manager account and includes its Check In poster PDF. If the address is not linked to an active account, no email will be sent. To reach the full audience, use “Email latest updates to managers and contacted venues.”
              </p>
            ) : outreachTemplate === "preapproval_video_application" ? (
              <p className="text-sm text-muted-foreground">
                This sends a one-time application link to {outreachEmail.trim() || "the invited email"}. The recipient must use that email, select a venue, and submit it for review. The link expires in 14 days; it does not approve the venue or grant account access.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                These emails invite a reply. They do not add a venue, grant account access, or start a registration deadline.
              </p>
            )}
            {outreachError && <p role="alert" className="text-sm text-destructive">{outreachError}</p>}
            <DialogFooter>
              <Button
                type="submit"
                disabled={
                  outreachSending ||
                  (outreachTemplate !== "latest_updates" && outreachName.trim().length < 2) ||
                  !outreachEmail.trim() ||
                  !selectedOutreachPreview
                }
              >
                {outreachSending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                {outreachSending ? "Sending…" : "Send email"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={managerUpdatesOpen}
        onOpenChange={(open) => {
          if (managerUpdateSending) return;
          setManagerUpdatesOpen(open);
          if (!open) {
            setManagerUpdateConfirmed(false);
            setManagerUpdateSendError("");
          }
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle>Send latest updates to managers and contacted venues</DialogTitle>
            <DialogDescription>
              Review both email versions and the current audience before sending. Each recipient receives an individual email.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border bg-muted/20 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Eligible audience</p>
                <p className="mt-1 text-sm font-medium">
                  {managerUpdateAudienceLoading
                    ? "Counting recipients…"
                    : managerUpdateAudienceCount === null
                      ? "Audience unavailable"
                      : `${managerUpdateAudienceCount} unique email${managerUpdateAudienceCount === 1 ? "" : "s"}`}
                </p>
                {!managerUpdateAudienceLoading &&
                  managerUpdateRegisteredManagerCount !== null &&
                  managerUpdateContactedProspectCount !== null && (
                    <p className="mt-1 text-sm" data-testid="text-manager-update-audience-breakdown">
                      {managerUpdateRegisteredManagerCount} active manager{managerUpdateRegisteredManagerCount === 1 ? "" : "s"} ·{" "}
                      {managerUpdateContactedProspectCount} previously contacted prospect{managerUpdateContactedProspectCount === 1 ? "" : "s"}
                    </p>
                  )}
                <p className="mt-1 text-xs text-muted-foreground">
                  Active owners and managers on approved venues receive both poster designs for each active venue. Previously contacted addresses without an active manager account receive an invitation version with no personalized QR. Duplicate addresses and anyone sent these updates in the past 24 hours are excluded.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={managerUpdateAudienceLoading || managerUpdateSending}
                onClick={() => {
                  setManagerUpdateRefreshKey((key) => key + 1);
                  setManagerUpdateConfirmed(false);
                }}
              >
                Refresh
              </Button>
            </div>
          </div>
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Email previews</p>
            {managerUpdatePreview ? (
              <div className="space-y-2 rounded-lg border bg-muted/20 p-4" data-testid="preview-registered-manager-update">
                <p className="text-xs font-semibold text-muted-foreground">Active registered managers</p>
                <p className="text-sm"><span className="font-medium">Subject:</span> {managerUpdatePreview.subject}</p>
                <p className="text-xs text-muted-foreground">Attachment: one A4 PDF pack with Garden and Midnight grid pages for every active venue.</p>
                <div className="max-h-44 overflow-y-auto whitespace-pre-wrap border-t pt-3 text-sm leading-relaxed">
                  {managerUpdatePreview.text}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Loading manager email preview…</p>
            )}
            {managerProspectUpdatePreview ? (
              <div className="space-y-2 rounded-lg border bg-muted/20 p-4" data-testid="preview-contacted-prospect-update">
                <p className="text-xs font-semibold text-muted-foreground">Previously contacted prospects</p>
                <p className="text-sm"><span className="font-medium">Subject:</span> {managerProspectUpdatePreview.subject}</p>
                <p className="text-xs text-muted-foreground">Invitation-style message; no venue QR posters are attached.</p>
                <div className="max-h-44 overflow-y-auto whitespace-pre-wrap border-t pt-3 text-sm leading-relaxed">
                  {managerProspectUpdatePreview.text}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Loading prospect invitation preview…</p>
            )}
          </div>
          {managerUpdateAudienceError && (
            <p role="alert" className="text-sm text-destructive">{managerUpdateAudienceError}</p>
          )}
          <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
            <input
              type="checkbox"
              checked={managerUpdateConfirmed}
              onChange={(event) => setManagerUpdateConfirmed(event.target.checked)}
              disabled={
                managerUpdateSending ||
                managerUpdateAudienceCount === null ||
                managerUpdateRegisteredManagerCount === null ||
                managerUpdateContactedProspectCount === null ||
                managerUpdateAudienceCount < 1
              }
              className="mt-1"
            />
            <span>
              I reviewed this email and confirm sending it to{" "}
              <strong>{managerUpdateAudienceCount ?? "the current"}</strong> unique email addresses across both groups.
            </span>
          </label>
          {managerUpdateSendError && (
            <p role="alert" className="text-sm text-destructive">{managerUpdateSendError}</p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setManagerUpdatesOpen(false)}
              disabled={managerUpdateSending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void sendManagerUpdates()}
              disabled={
                managerUpdateSending ||
                managerUpdateAudienceLoading ||
                managerUpdateAudienceCount === null ||
                managerUpdateRegisteredManagerCount === null ||
                managerUpdateContactedProspectCount === null ||
                managerUpdateAudienceCount < 1 ||
                !managerUpdateConfirmed ||
                !managerUpdatePreview ||
                !managerProspectUpdatePreview
              }
            >
              {managerUpdateSending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
              {managerUpdateSending ? "Sending…" : "Send to all recipients"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {inviteTarget && (
        <VenueInviteDialog
          key={inviteTarget.id}
          open={inviteDialogOpen}
          onOpenChange={(open) => {
            setInviteDialogOpen(open);
            if (!open) setInviteTarget(null);
          }}
          venueName={inviteTarget.businessName}
          defaultEmail={inviteTarget.contactEmail ?? ""}
          sending={inviteSending}
          onSend={sendVenueInvite}
        />
      )}
      <VenueRegistrationDraftsDialog
        open={registrationDraftDialogOpen}
        onOpenChange={setRegistrationDraftDialogOpen}
      />

      {/* Sidebar List */}
      <div className="w-full md:w-[400px] flex-shrink-0 border-r border-border bg-muted/20 flex flex-col h-full z-10 relative">
        <div className="border-b border-border bg-card shrink-0">
          <div className="px-4 pt-3 pb-2 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold tracking-tight text-lg">
              <div className="w-8 h-8 bg-primary text-primary-foreground rounded flex items-center justify-center">
                <Shield className="w-4 h-4" />
              </div>
              Venue Admin
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" onClick={() => setPasswordDialogOpen(true)} title="Change password" aria-label="Change password">
                <KeyRound className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={handleLogout} title="Sign Out" aria-label="Sign Out">
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
            <nav aria-label="Venue Admin destinations" className="grid grid-cols-2 gap-1">
              <Button variant={adminView === "applications" ? "secondary" : "ghost"} size="sm" onClick={() => setAdminView("applications")} data-testid="nav-applications" aria-current={adminView === "applications" ? "page" : undefined}>
                <FileText className="mr-1.5 h-4 w-4" />Applications
              </Button>
              <Button variant={adminView === "outreach-history" ? "secondary" : "ghost"} size="sm" onClick={() => { setOutreachHistorySearch(""); setAdminView("outreach-history"); }} data-testid="nav-invited-venues" aria-current={adminView === "outreach-history" ? "page" : undefined}>
                <History className="mr-1.5 h-4 w-4" />Invited Venues
              </Button>
              <Button
                variant={adminView === "applications" && filterStatus === "approved" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => {
                  setAdminView("applications");
                  setFilterStatus("approved");
                  setFilterSource("all");
                  setFromDate("");
                  setToDate("");
                  setSearch("");
                  setSelectedAppId(null);
                }}
                data-testid="nav-venue-directory"
                aria-current={adminView === "applications" && filterStatus === "approved" ? "page" : undefined}
              >
                <Building2 className="mr-1.5 h-4 w-4" />Venue Directory
              </Button>
              <Button variant={adminView === "agents" ? "secondary" : "ghost"} size="sm" onClick={() => setAdminView("agents")} data-testid="nav-sales-agents" aria-current={adminView === "agents" ? "page" : undefined}>
                <Users className="mr-1.5 h-4 w-4" />Sales Agents
              </Button>
              <Button variant={adminView === "content-reports" ? "secondary" : "ghost"} size="sm" onClick={() => setAdminView("content-reports")} data-testid="nav-content-reports" aria-current={adminView === "content-reports" ? "page" : undefined}>
                <Flag className="mr-1.5 h-4 w-4" />Content Reports
              </Button>
              <Button variant={adminView === "dating-photo-verification" ? "secondary" : "ghost"} size="sm" onClick={() => setAdminView("dating-photo-verification")} data-testid="nav-dating-photo-verification" aria-current={adminView === "dating-photo-verification" ? "page" : undefined}>
                <UserCheck className="mr-1.5 h-4 w-4" />Dating Verification
              </Button>
              <Button variant={adminView === "intro-profiles" ? "secondary" : "ghost"} size="sm" onClick={() => setAdminView("intro-profiles")} data-testid="nav-intro-profiles" aria-current={adminView === "intro-profiles" ? "page" : undefined}>
                <FileText className="mr-1.5 h-4 w-4" />Intro Profiles
              </Button>
            </nav>
          </div>
          <div className="flex gap-2 px-4 pb-3">
            <Button size="sm" className="flex-1 gap-1.5" onClick={() => setQuickAddOpen(true)}>
              <Plus className="w-4 h-4" />
              Add venue
            </Button>
            <Button size="sm" variant="outline" className="flex-1 gap-1.5" onClick={() => setOutreachOpen(true)} data-testid="button-invite-venue">
              <Mail className="w-4 h-4" />
              Invite venue
            </Button>
          </div>
          <div className="px-4 pb-3">
            <Button
              size="sm"
              variant="outline"
              className="w-full gap-1.5"
              onClick={() => setOsmAttractionImportOpen(true)}
              data-testid="button-import-osm-attractions"
            >
              <MapPin className="h-4 w-4" />
              Import tourist attractions
            </Button>
          </div>
          <div className="px-4 pb-3">
            <Button
              size="sm"
              variant="outline"
              className="w-full gap-1.5"
              onClick={() => setRegistrationDraftDialogOpen(true)}
              data-testid="open-registration-drafts"
            >
              <Mail className="w-4 h-4" />
              Prepare registration drafts
            </Button>
          </div>
            <div className="px-4 pb-3">
              <Button
                size="sm"
                variant="outline"
                className="h-9 w-full justify-start gap-2"
                onClick={() => setManagerUpdatesOpen(true)}
                data-testid="button-latest-venue-updates"
              >
                <Mail className="h-4 w-4" />
                Email latest updates to managers and contacted venues
              </Button>
            </div>
        </div>

        <div className="p-3 border-b border-border bg-card/50 space-y-3 shrink-0">
          <div className="flex items-center gap-2">
            <Select value={filterStatus} onValueChange={(val: ListStatus) => { setFilterStatus(val); setSelectedAppId(null); }}>
              <SelectTrigger className="w-full bg-background font-medium h-9">
                <SelectValue placeholder="Filter Queue" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="queue">Actionable Queue ({(counts.submitted ?? 0) + (counts.under_review ?? 0) + (counts.resubmitted ?? 0)})</SelectItem>
                <SelectItem value="all">All Applications ({Object.values(counts).reduce((a,b)=>a+b, 0)})</SelectItem>
                <SelectItem value="submitted">Submitted ({counts.submitted || 0})</SelectItem>
                <SelectItem value="under_review">Under Review ({counts.under_review || 0})</SelectItem>
                <SelectItem value="resubmitted">Resubmitted ({counts.resubmitted || 0})</SelectItem>
                <SelectItem value="changes_requested">Changes Requested ({counts.changes_requested || 0})</SelectItem>
                <SelectItem value="approved">Approved ({counts.approved || 0})</SelectItem>
                <SelectItem value="rejected">Rejected ({counts.rejected || 0})</SelectItem>
                <SelectItem value="withdrawn">Withdrawn ({counts.withdrawn || 0})</SelectItem>
                <SelectItem value="expired">Expired ({counts.expired || 0})</SelectItem>
                <SelectItem value="draft">Draft ({counts.draft || 0})</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={() => void refetchApplications()}
              disabled={isFetchingApps}
              title="Refresh applications"
            >
              <RefreshCw className={`w-4 h-4 ${isFetchingApps ? "animate-spin" : ""}`} />
            </Button>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="icon" className={`h-9 w-9 shrink-0 ${fromDate || toDate || filterSource !== "all" ? "border-primary text-primary bg-primary/5" : ""}`}>
                  <Filter className="w-4 h-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-80" align="end">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Source</Label>
                    <Select value={filterSource} onValueChange={(val) => { setFilterSource(val as "all" | "mobile" | "web" | "agent" | "admin"); setSelectedAppId(null); }}>
                      <SelectTrigger className="w-full bg-background h-9 text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All sources</SelectItem>
                        <SelectItem value="mobile">Mobile</SelectItem>
                        <SelectItem value="web">Web</SelectItem>
                        <SelectItem value="agent">Agent</SelectItem>
                        <SelectItem value="admin">Admin added</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <h4 className="font-semibold text-sm">Date Range</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">From</Label>
                      <Input 
                        type="date" 
                        value={fromDate} 
                        onChange={(e) => setFromDate(e.target.value)} 
                        className="text-sm h-9"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">To</Label>
                      <Input 
                        type="date" 
                        value={toDate} 
                        onChange={(e) => setToDate(e.target.value)} 
                        className="text-sm h-9"
                      />
                    </div>
                  </div>
                  {(fromDate || toDate || filterSource !== "all") && (
                    <Button 
                      variant="ghost" 
                      className="w-full h-8 text-xs text-muted-foreground" 
                      onClick={() => { setFromDate(""); setToDate(""); setFilterSource("all"); }}
                    >
                      Clear Filters
                    </Button>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => { setSearch(event.target.value); setSelectedAppId(null); }}
              placeholder="Search venue, place ID, owner, or application ID"
              className="h-9 pl-8 text-sm"
              aria-label="Search applications"
            />
          </div>
          {hasActiveFilters && (
            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>Showing filtered results.</span>
              <Button variant="link" className="h-auto p-0 text-xs" onClick={resetFilters}>
                Show full review queue
              </Button>
            </div>
          )}
        </div>

        <ScrollArea className="flex-1">
          <div className="p-3 space-y-2">
            {isLoadingApps ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="p-4 rounded-lg border border-border bg-card flex flex-col gap-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-3 w-1/3 mt-2" />
                </div>
              ))
            ) : applications.length === 0 ? (
              <div className="text-center py-16 px-4">
                <div className="w-12 h-12 rounded-full bg-muted/50 border border-border flex items-center justify-center mx-auto mb-4 text-muted-foreground">
                  <Check className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-semibold">{hasActiveFilters ? "No matching applications" : "Review queue is clear"}</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {hasActiveFilters
                    ? "Try removing filters or search terms to view the full queue."
                    : "New and resubmitted applications appear here automatically."}
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  {hasActiveFilters && (
                    <Button variant="outline" size="sm" onClick={resetFilters}>
                      Show full review queue
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => void refetchApplications()} disabled={isFetchingApps}>
                    <RefreshCw className={`mr-1.5 w-3.5 h-3.5 ${isFetchingApps ? "animate-spin" : ""}`} /> Refresh
                  </Button>
                </div>
              </div>
            ) : (
              applications.map(app => (
                <button
                  key={app.id}
                  onClick={() => setSelectedAppId(app.id)}
                  className={`w-full text-left transition-all duration-200 border rounded-lg p-3 group
                    ${selectedAppId === app.id 
                      ? "bg-primary/[0.03] border-primary/40 shadow-sm ring-1 ring-primary/10" 
                      : "bg-card border-border hover:border-primary/30 hover:bg-muted/30"
                    }`}
                >
                  <div className="flex justify-between items-start mb-1 gap-2">
                    <h4 className={`font-semibold text-sm truncate flex-1 ${selectedAppId === app.id ? "text-primary" : "text-foreground"}`}>
                      {app.businessName}
                    </h4>
                    <StatusBadge status={app.applicationStatus} label={app.statusLabel || app.applicationStatus} />
                  </div>
                  <p className="text-xs text-muted-foreground truncate mb-2">{app.placeName}</p>
                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center text-[10px] text-muted-foreground gap-1.5 font-medium">
                      <Clock className="w-3 h-3" />
                      {format(new Date(app.submittedAt ?? app.createdAt), "MMM d, h:mm a")}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {app.applicationSource && (
                        <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded font-semibold tracking-wider uppercase">
                          {app.applicationSource === "mobile" ? "Mobile" : app.applicationSource === "web" ? "Web" : app.applicationSource === "agent" ? "Agent" : app.applicationSource}
                        </span>
                      )}
                      {app.applicationStatus === "under_review" && (
                        <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-semibold tracking-wider uppercase">In Progress</span>
                      )}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Workspace Detail */}
      <div className="flex-1 flex flex-col h-full bg-card overflow-hidden">
        {!selectedAppId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-muted/10">
            <div className="w-16 h-16 rounded-2xl bg-muted border border-border flex items-center justify-center mb-6 shadow-sm">
              <Building2 className="w-8 h-8 text-muted-foreground opacity-60" />
            </div>
            <h2 className="text-xl font-bold mb-2">Select an application</h2>
            <p className="text-sm text-muted-foreground max-w-sm">
              Choose a venue application from the queue to review documents and make a decision.
            </p>
          </div>
        ) : isLoadingDetail ? (
          <div className="p-8 space-y-8">
            <div className="space-y-4">
              <Skeleton className="h-10 w-1/3" />
              <Skeleton className="h-5 w-1/4" />
            </div>
            <div className="grid grid-cols-2 gap-8">
              <Skeleton className="h-64 w-full rounded-xl" />
              <Skeleton className="h-64 w-full rounded-xl" />
            </div>
          </div>
        ) : selectedApp ? (
          <>
            <div className="h-16 px-6 md:px-10 flex items-center justify-between border-b border-border bg-card shrink-0">
              <div className="flex items-center gap-3">
                <StatusBadge status={selectedApp.applicationStatus} label={selectedApp.statusLabel || selectedApp.applicationStatus} />
                <span className="text-sm text-muted-foreground font-mono bg-muted px-2 py-0.5 rounded">ID: {selectedApp.id}</span>
              </div>
              
              {isActionable && (
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => openDecision("note")}>
                    <Edit3 className="w-4 h-4 mr-2" /> Note
                  </Button>
                  
                  {canWithdraw && (
                    <Button variant="outline" size="sm" className="text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => openDecision("withdraw")}>
                      <XCircle className="w-4 h-4 mr-2" /> Withdraw
                    </Button>
                  )}
                  {(selectedApp.applicationStatus === "submitted" || selectedApp.applicationStatus === "resubmitted") && (
                    <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-white" onClick={handleStartReview} disabled={isPending}>
                      <History className="w-4 h-4 mr-2" /> Start Review
                    </Button>
                  )}
                  {selectedApp.applicationStatus === "under_review" && (
                    <>
                      <Button variant="outline" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => openDecision("reject")}>
                        <X className="w-4 h-4 mr-2" /> Reject
                      </Button>
                      <Button variant="outline" size="sm" className="text-amber-600 hover:text-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/30" onClick={() => openDecision("changes")}>
                        <CornerDownLeft className="w-4 h-4 mr-2" /> Request Changes
                      </Button>
                      <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => openDecision("approve")}>
                        <Check className="w-4 h-4 mr-2" /> Approve
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Assign Agent bar */}
            <div className="px-6 md:px-10 py-1.5 border-b border-border bg-muted/30 flex items-center gap-2 shrink-0 text-xs text-muted-foreground">
              <span className="font-medium">Agent:</span>
              {localAssignedAgentId ? (
                <span className="text-foreground font-semibold">
                  {assignableAgents.find((a) => a.id === localAssignedAgentId)?.displayName ?? `Agent #${localAssignedAgentId}`}
                </span>
              ) : (
                <span className="italic">Unassigned</span>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs ml-auto gap-1 text-muted-foreground hover:text-foreground"
                onClick={() => { void loadAssignableAgents(); setAssignAgentOpen(true); }}
              >
                <UserCheck className="w-3 h-3" />
                {localAssignedAgentId ? "Change" : "Assign"}
              </Button>
            </div>

            <ScrollArea className="flex-1 bg-muted/10">
              <div className="max-w-5xl mx-auto p-6 md:p-10 space-y-8">
                {/* Header */}
                <div>
                  <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight mb-3 text-foreground">{selectedApp.businessName}</h1>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
                    <div className="flex items-center gap-1.5 font-medium">
                      <MapPin className="w-4 h-4" />
                      {selectedApp.placeName}
                    </div>
                    <div className="flex items-center gap-1.5 font-mono bg-muted/50 px-2 py-1 rounded">
                      PID: {selectedApp.placeId}
                    </div>
                     <Button asChild size="sm" variant="outline" className="h-8 gap-1.5">
                       <a
                         href={getGoogleMapsUrl(selectedApp)}
                         target="_blank"
                         rel="noopener noreferrer"
                         aria-label={`Check ${selectedApp.placeName} on Google Maps`}
                       >
                         <MapPin className="w-3.5 h-3.5" />
                         Check on Google Maps
                         <ExternalLink className="w-3.5 h-3.5" />
                       </a>
                     </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Left Column: Details */}
                  <div className="lg:col-span-2 space-y-6">
                    {adminManaged && <AdminManagedVenuePanel key={selectedApp.id} profileId={selectedApp.id} />}
                    {selectedApp.applicationStatus === "approved" && !adminManaged && (
                      <VenueActivationPolicyPanel
                        key={`${selectedApp.id}-${regLinkResult?.appId === selectedApp.id && regLinkResult.emailSent ? regLinkResult.token : "initial"}`}
                        profileId={selectedApp.id}
                      />
                    )}
                    <Card className="shadow-sm">
                      <CardHeader className="pb-3 border-b border-border/50">
                        <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                          <Info className="w-4 h-4" />
                          Business Details
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-0">
                        <dl className="divide-y divide-border/50 text-sm">
                          <div className="grid grid-cols-3 gap-4 p-5 hover:bg-muted/20 transition-colors">
                            <dt className="font-medium text-muted-foreground">Contact Email</dt>
                            <dd className="col-span-2">
                              {(selectedApp as unknown as Record<string, unknown>).contactEmail ? (
                                <a
                                  href={`mailto:${String((selectedApp as unknown as Record<string, unknown>).contactEmail)}`}
                                  className="font-medium text-primary hover:underline inline-flex items-center gap-1.5"
                                >
                                  <Mail className="w-3.5 h-3.5 shrink-0" />
                                  {String((selectedApp as unknown as Record<string, unknown>).contactEmail)}
                                </a>
                              ) : (
                                <span className="text-muted-foreground italic">No email on file</span>
                              )}
                            </dd>
                          </div>
                          <div className="grid grid-cols-3 gap-4 p-5 hover:bg-muted/20 transition-colors">
                            <dt className="font-medium text-muted-foreground">Tagline</dt>
                            <dd className="col-span-2 font-medium">{selectedApp.tagline || "—"}</dd>
                          </div>
                          <div className="grid grid-cols-3 gap-4 p-5 hover:bg-muted/20 transition-colors">
                            <dt className="font-medium text-muted-foreground">Description</dt>
                            <dd className="col-span-2 whitespace-pre-wrap leading-relaxed">{selectedApp.description || "—"}</dd>
                          </div>
                          <div className="grid grid-cols-3 gap-4 p-5 hover:bg-muted/20 transition-colors">
                            <dt className="font-medium text-muted-foreground">Coordinates</dt>
                            <dd className="col-span-2 font-mono text-xs">
                              {selectedApp.lat}, {selectedApp.lng}
                            </dd>
                          </div>
                          <div className="grid grid-cols-3 gap-4 p-5 hover:bg-muted/20 transition-colors">
                            <dt className="font-medium text-muted-foreground">Registration Notes</dt>
                            <dd className="col-span-2 whitespace-pre-wrap p-3 bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-900/30 rounded-md text-amber-900 dark:text-amber-200">
                              {selectedApp.registrationNotes || "No additional notes provided."}
                            </dd>
                          </div>
                        </dl>
                      </CardContent>
                    </Card>

                    {!adminManaged && <Card className="shadow-sm border-primary/20">
                      <CardHeader className="pb-3 border-b border-border/50 bg-primary/[0.02]">
                        <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                          <FileText className="w-4 h-4" />
                          Proof of Ownership
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-5">
                        {selectedApp.verificationDocUrl ? (
                          <a 
                            href={selectedApp.verificationDocUrl}
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="flex items-center justify-between p-4 rounded-lg border border-border bg-card hover:border-primary/50 hover:shadow-sm transition-all group"
                          >
                            <div className="flex items-center gap-4">
                              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                                <FileText className="w-6 h-6 text-primary" />
                              </div>
                              <div>
                                <p className="font-semibold text-foreground group-hover:text-primary transition-colors">Verification Document</p>
                                <p className="text-xs text-muted-foreground">Opens in a new tab</p>
                              </div>
                            </div>
                            <ExternalLink className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
                          </a>
                        ) : (
                          <div className="flex flex-col items-center justify-center py-10 px-4 text-center border-2 rounded-lg border-dashed border-destructive/20 bg-destructive/5">
                            <AlertCircle className="w-8 h-8 text-destructive mb-3 opacity-80" />
                            <p className="text-sm font-semibold text-destructive">Missing Documentation</p>
                            <p className="text-xs text-destructive/80 mt-1 max-w-[250px]">
                              Applicant did not provide a verification document. You may need to request changes or reject.
                            </p>
                          </div>
                        )}
                      </CardContent>
                    </Card>}
                  </div>

                  {/* Right Column: Audit & Meta */}
                  <div className="space-y-6">
                    <Card className="shadow-sm">
                      <CardHeader className="pb-3 border-b border-border/50">
                        <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                          Applicant
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-5 text-sm space-y-4">
                        {(selectedApp as unknown as Record<string, unknown>).applicationSource === "web" && (
                          <div>
                            <Badge variant="secondary" className="bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300">
                              Web application
                            </Badge>
                          </div>
                        )}
                        {!!(selectedApp as unknown as Record<string, unknown>).contactName && (
                          <div>
                            <span className="block text-xs font-medium text-muted-foreground mb-1">Contact Name</span>
                            <span className="font-medium">{String((selectedApp as unknown as Record<string, unknown>).contactName)}</span>
                          </div>
                        )}
                        {!!(selectedApp as unknown as Record<string, unknown>).contactEmail && (
                          <div>
                            <span className="block text-xs font-medium text-muted-foreground mb-1">Contact Email</span>
                            <a
                              href={`mailto:${String((selectedApp as unknown as Record<string, unknown>).contactEmail)}`}
                              className="font-medium text-primary hover:underline"
                            >
                              {String((selectedApp as unknown as Record<string, unknown>).contactEmail)}
                            </a>
                          </div>
                        )}
                        <div>
                          <span className="block text-xs font-medium text-muted-foreground mb-1">{adminManaged ? "Management" : "Owner UID"}</span>
                          {adminManaged
                            ? <Badge variant="secondary">Managed in Venue Admin</Badge>
                            : <span className="font-mono text-xs bg-muted px-2 py-1 rounded break-all select-all">{selectedApp.ownerUid}</span>}
                        </div>
                        <div>
                          <span className="block text-xs font-medium text-muted-foreground mb-1">Submitted At</span>
                          <span className="font-medium">
                             {format(new Date(selectedApp.submittedAt ?? selectedApp.createdAt), "MMM d, yyyy, h:mm a")}
                          </span>
                        </div>
                      </CardContent>
                    </Card>

                    {selectedApp.applicationStatus === "approved" && !adminManaged && (
                      <Card className="shadow-sm">
                        <CardHeader className="pb-3 border-b border-border/50">
                          <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                            <KeyRound className="w-4 h-4" />
                            Portal Access
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="p-5 text-sm space-y-3">
                          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
                            <div>
                              <p className="font-semibold text-foreground">Reach the right person</p>
                              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                Have a general email from the venue's website? Ask for the manager contact first, or send a personal registration invitation directly.
                              </p>
                            </div>
                            <Button
                              size="sm"
                              className="w-full gap-2"
                              onClick={() => {
                                setInviteTarget(selectedApp);
                                setInviteDialogOpen(true);
                              }}
                              data-testid="button-open-venue-invite"
                            >
                              <Mail className="h-4 w-4" />
                              Choose an email template
                            </Button>
                          </div>
                          {/* ── Success: email was sent ── */}
                          {regLinkResult?.appId === selectedApp.id && regLinkResult.emailSent ? (
                            <div className="space-y-3">
                              <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20 p-3">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                                <div className="space-y-0.5">
                                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Setup email sent</p>
                                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                                    Sent to <span className="font-medium">{regLinkResult.contactEmail}</span>
                                  </p>
                                  <p className="text-xs text-emerald-700/80 dark:text-emerald-500">
                                    Expires {format(new Date(regLinkResult.expiresAt), "MMM d, yyyy 'at' h:mm a")}
                                  </p>
                                </div>
                              </div>
                              <Button
                                size="sm"
                                variant="outline"
                                className="w-full"
                                onClick={() => {
                                  void navigator.clipboard.writeText(
                                    `${window.location.origin}/venue-manager/register?token=${regLinkResult.token}`,
                                  );
                                  toast({ title: "Copied", description: "Registration link copied to clipboard." });
                                }}
                              >
                                Copy link
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="w-full text-muted-foreground"
                                disabled={regLinkLoading}
                                onClick={() => void generateRegistrationLink(selectedApp.id, true, regLinkResult.contactEmail ?? undefined, regLinkResult.emailTemplate)}
                              >
                                {regLinkLoading ? "Sending…" : "Resend email"}
                              </Button>
                            </div>
                          ) : regLinkResult?.appId === selectedApp.id ? (
                             /* ── Link generated but not emailed, or email delivery failed ── */
                            <div className="space-y-2">
                              <p className="text-xs text-muted-foreground leading-relaxed">
                                 {regLinkResult.emailRequested
                                   ? regLinkResult.emailError === "gmail_connection_failed"
                                     ? "The sender Gmail connection cannot send email. Reconnect the account and retry, or share this link manually."
                                     : regLinkResult.emailError === "auth_failed"
                                      ? "The sender Gmail account rejected the login. Reconnect Gmail and check Sent before retrying, or share this link manually."
                                     : "Email delivery failed. Check the connected Gmail account and retry, or share this link manually."
                                   : "This link has not been emailed yet. Send it to the owner below, or copy and share it manually."}
                              </p>
                              <div className="font-mono text-[11px] break-all bg-muted p-2 rounded select-all leading-relaxed">
                                {`${window.location.origin}/venue-manager/register?token=${regLinkResult.token}`}
                              </div>
                              <p className="text-xs text-muted-foreground">
                                Expires {format(new Date(regLinkResult.expiresAt), "MMM d, yyyy 'at' h:mm a")}
                              </p>
                              <Button
                                size="sm"
                                variant="outline"
                                className="w-full"
                                onClick={() => {
                                  void navigator.clipboard.writeText(
                                    `${window.location.origin}/venue-manager/register?token=${regLinkResult.token}`,
                                  );
                                  toast({ title: "Copied", description: "Registration link copied to clipboard." });
                                }}
                              >
                                Copy link
                              </Button>
                               {regLinkResult.contactEmail && (
                                 <Button
                                   size="sm"
                                   className="w-full"
                                   disabled={regLinkLoading}
                                    onClick={() => void generateRegistrationLink(selectedApp.id, true, regLinkResult.contactEmail ?? undefined, regLinkResult.emailTemplate)}
                                 >
                                   <Send className="w-3.5 h-3.5 mr-1.5" />
                                   {regLinkLoading ? "Sending…" : regLinkResult.emailRequested ? "Retry sending email" : "Send by email"}
                                 </Button>
                               )}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="w-full text-muted-foreground"
                                disabled={regLinkLoading}
                                onClick={() => void generateRegistrationLink(selectedApp.id, false, regLinkResult.contactEmail ?? undefined, regLinkResult.emailTemplate)}
                              >
                                {regLinkLoading ? "Generating…" : "Generate a new link"}
                              </Button>
                            </div>
                          ) : (
                            /* ── Initial state: no link generated yet ── */
                            <div className="space-y-2">
                              <p className="text-muted-foreground text-xs leading-relaxed">
                                Send the venue owner a setup link so they can create their Venue Manager account.
                                The email includes step-by-step instructions. Resending does not extend the original 14-day registration deadline.
                              </p>
                              {!(selectedApp as unknown as Record<string, unknown>).contactEmail && (
                                <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded p-2">
                                  No contact email on file — you can still generate a link to copy and share manually.
                                </p>
                              )}
                              <Button
                                size="sm"
                                className="w-full"
                                disabled={regLinkLoading || !(selectedApp as unknown as Record<string, unknown>).contactEmail}
                                onClick={() => void generateRegistrationLink(selectedApp.id, true)}
                              >
                                <Send className="w-3.5 h-3.5 mr-1.5" />
                                {regLinkLoading ? "Sending…" : "Send Registration Link"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="w-full text-muted-foreground"
                                disabled={regLinkLoading || !(selectedApp as unknown as Record<string, unknown>).contactEmail}
                                onClick={() => void generateRegistrationLink(selectedApp.id, false)}
                              >
                                {regLinkLoading ? "Generating…" : "Generate link without emailing"}
                              </Button>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )}

                    <Card className="shadow-sm border-destructive/30">
                      <CardHeader className="pb-3 border-b border-destructive/20">
                        <CardTitle className="text-sm font-semibold uppercase tracking-wider text-destructive/70 flex items-center gap-2">
                          <Trash2 className="w-4 h-4" />
                          Danger Zone
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="p-5 text-sm space-y-3">
                        <p className="text-muted-foreground text-xs leading-relaxed">
                          Permanently delete this venue and all associated data — events, rewards,
                          announcements, manager accounts, and the full application history.
                          This cannot be undone.
                        </p>
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full border-destructive/40 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                          onClick={() => { setDeleteDialogOpen(true); setDeleteConfirmName(""); }}
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                          Delete Venue
                        </Button>
                      </CardContent>
                    </Card>

                    <Card className="shadow-sm flex-1">
                      <CardHeader className="flex-row items-center justify-between gap-2 pb-3 border-b border-border/50">
                        <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                          <History className="w-4 h-4" />
                          Audit Trail
                        </CardTitle>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          data-testid="button-view-venue-invitation-history"
                          onClick={() => {
                            setOutreachHistorySearch(selectedApp.businessName);
                            setAdminView("outreach-history");
                          }}
                        >
                          Invitation history
                        </Button>
                      </CardHeader>
                      <CardContent className="p-0">
                        <div className="max-h-[400px] overflow-y-auto p-5">
                          <div className="space-y-6 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-border before:to-transparent">
                            {history.length === 0 ? (
                              <p className="text-sm text-muted-foreground text-center italic relative z-10">No history available.</p>
                            ) : (
                              history.map((entry: VenueApplicationReviewHistoryEntry) => (
                                <div key={entry.id} className="relative z-10 flex items-start gap-4">
                                  <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2 border-background shadow-sm
                                    ${entry.eventType === "email_sent" ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-900/20 dark:text-indigo-400" :
                                      entry.actorRole === "applicant" ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" :
                                      entry.actorRole === "admin" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                                    {entry.eventType === "email_sent" ? <Mail className="w-4 h-4" /> :
                                     entry.actorRole === "applicant" ? <Building2 className="w-4 h-4" /> :
                                     entry.actorRole === "admin" ? <Shield className="w-4 h-4" /> : <Info className="w-4 h-4" />}
                                  </div>
                                  <div className="flex-1 bg-card border border-border/50 rounded-lg p-3 shadow-sm space-y-2">
                                    <div className="flex justify-between items-start gap-2">
                                      <div>
                                        <p className="text-xs font-semibold capitalize text-muted-foreground">
                                          {entry.eventType === "email_sent" ? "system" : entry.actorRole}
                                        </p>
                                        <p className="text-sm font-medium mt-0.5">
                                          {entry.eventType === "email_sent" ? (
                                            <>Email sent to <span className="font-bold text-foreground">{String(entry.metadata?.sentTo ?? entry.metadata?.to ?? "applicant")}</span></>
                                          ) : entry.toStatus ? (
                                            <>Changed status to <span className="font-bold text-foreground">{entry.toStatus}</span></>
                                          ) : (
                                            "Added note"
                                          )}
                                        </p>
                                      </div>
                                      <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                                        {format(new Date(entry.createdAt), "MMM d, h:mm a")}
                                      </span>
                                    </div>

                                    {entry.eventType === "email_sent" && entry.metadata?.template != null && (
                                      <div className="rounded border border-indigo-100 bg-indigo-50 px-2 py-1.5 text-xs text-indigo-900 dark:border-indigo-900/30 dark:bg-indigo-900/10 dark:text-indigo-200" data-testid={`text-venue-email-template-${entry.id}`}>
                                        <span className="mr-1.5 text-[10px] font-bold uppercase tracking-wider opacity-70">Template</span>
                                        {String(entry.metadata.template).replace(/_/g, " ")}
                                      </div>
                                    )}

                                    {entry.eventType === "email_sent" && entry.metadata?.subject != null && (
                                      <div className="bg-indigo-50 dark:bg-indigo-900/10 border border-indigo-100 dark:border-indigo-900/30 rounded p-2 text-sm text-indigo-900 dark:text-indigo-200">
                                        <span className="text-[10px] font-bold uppercase tracking-wider block mb-1 opacity-70">Subject</span>
                                        {String(entry.metadata.subject)}
                                      </div>
                                    )}
                                    
                                    {entry.applicantMessage && (
                                      <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded p-2 text-sm text-blue-900 dark:text-blue-200">
                                        <span className="text-[10px] font-bold uppercase tracking-wider block mb-1 opacity-70">Message to Applicant</span>
                                        {entry.applicantMessage}
                                      </div>
                                    )}
                                    
                                    {entry.internalNote && (
                                      <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-900/30 rounded p-2 text-sm text-amber-900 dark:text-amber-200 flex gap-2 items-start">
                                        <Shield className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-60" />
                                        <div>
                                          <span className="text-[10px] font-bold uppercase tracking-wider block mb-0.5 opacity-70">Internal Note (Hidden)</span>
                                          {entry.internalNote}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </div>
              </div>
            </ScrollArea>
          </>
        ) : null}
      </div>

      {/* Delete Venue Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={(open) => { if (!open && !deleteLoading) { setDeleteDialogOpen(false); setDeleteConfirmName(""); } }}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="w-5 h-5" /> Delete Venue
            </DialogTitle>
            <DialogDescription>
              This will permanently delete <strong>{selectedApp?.businessName}</strong> and all
               venue-specific data — content, registration links, guest records, and application
               history. Manager records used only by this venue are removed. Shared Met logins
               and access to other venues are kept, so the same email can set up a new venue
               using its existing Met login. <strong>This cannot be undone.</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-4">
            <Label htmlFor="delete-confirm" className="text-xs font-bold uppercase tracking-wider">
              Type the venue name to confirm
            </Label>
            <Input
              id="delete-confirm"
              placeholder={selectedApp?.businessName ?? ""}
              value={deleteConfirmName}
              onChange={(e) => setDeleteConfirmName(e.target.value)}
              autoComplete="off"
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setDeleteDialogOpen(false); setDeleteConfirmName(""); }} disabled={deleteLoading}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteLoading || deleteConfirmName.trim() !== (selectedApp?.businessName ?? "").trim()}
              onClick={() => selectedApp && void deleteVenue(selectedApp.id, selectedApp.businessName)}
            >
              {deleteLoading ? "Deleting…" : "Delete Venue"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unified Decision Dialog */}
      <Dialog open={!!decisionDialog} onOpenChange={(open) => !open && setDecisionDialog(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {decisionDialog === "approve" && <><Check className="w-5 h-5 text-emerald-600" /> Approve Application</>}
              {decisionDialog === "reject" && <><X className="w-5 h-5 text-red-600" /> Reject Application</>}
              {decisionDialog === "changes" && <><CornerDownLeft className="w-5 h-5 text-amber-600" /> Request Changes</>}
              {decisionDialog === "withdraw" && <><XCircle className="w-5 h-5 text-slate-600" /> Admin Withdraw</>}
              {decisionDialog === "note" && <><Edit3 className="w-5 h-5 text-blue-600" /> Add Internal Note</>}
            </DialogTitle>
            <DialogDescription>
              {decisionDialog === "approve" && `You are approving ${selectedApp?.businessName}. This grants venue ownership.`}
              {decisionDialog === "reject" && `You are rejecting ${selectedApp?.businessName}. They can resubmit later.`}
              {decisionDialog === "changes" && `Ask ${selectedApp?.businessName} to fix issues and resubmit.`}
              {decisionDialog === "withdraw" && `Administratively withdraw this application. It will not be actionable anymore.`}
              {decisionDialog === "note" && `Record a note on the audit trail for other reviewers.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {isMessageRequired && (
              <div className="space-y-2">
                <Label htmlFor="applicant-message" className="text-xs font-bold uppercase tracking-wider flex justify-between">
                  <span>Message to Applicant <span className="text-destructive">*</span></span>
                  <span className="text-muted-foreground normal-case font-normal text-[10px]">They will see this</span>
                </Label>
                <Textarea 
                  id="applicant-message"
                  placeholder="Explain exactly what the applicant needs to know..."
                  value={applicantMessage}
                  onChange={(e) => setApplicantMessage(e.target.value)}
                  className="min-h-[100px] resize-none border-blue-200 focus-visible:ring-blue-500"
                  autoFocus
                />
                {applicantMessage.length > 0 && applicantMessage.length < 3 && (
                  <p className="text-xs text-destructive">Must be at least 3 characters.</p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="internal-note" className="text-xs font-bold uppercase tracking-wider flex justify-between text-amber-700 dark:text-amber-500">
                <span>Internal Note {isInternalNoteRequired && <span className="text-destructive">*</span>}</span>
                <span className="opacity-80 normal-case font-normal text-[10px]">Reviewers only</span>
              </Label>
              <Textarea 
                id="internal-note"
                placeholder={isInternalNoteRequired ? "Record your note here..." : "Optional internal context..."}
                value={internalNote}
                onChange={(e) => setInternalNote(e.target.value)}
                className="min-h-[80px] resize-none bg-amber-50/50 dark:bg-amber-900/10 border-amber-200 focus-visible:ring-amber-500"
                autoFocus={decisionDialog === "note"}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setDecisionDialog(null)} disabled={isPending}>Cancel</Button>
            <Button 
              onClick={submitDecision} 
              disabled={isPending || !canSubmitDecision()}
              className={
                decisionDialog === "approve" ? "bg-emerald-600 hover:bg-emerald-700 text-white" :
                decisionDialog === "reject" ? "bg-red-600 hover:bg-red-700 text-white" :
                decisionDialog === "changes" ? "bg-amber-600 hover:bg-amber-700 text-white" :
                ""
              }
            >
              {isPending ? "Submitting..." : 
               decisionDialog === "approve" ? "Confirm Approval" :
               decisionDialog === "reject" ? "Confirm Rejection" :
               decisionDialog === "changes" ? "Send Request" :
               decisionDialog === "withdraw" ? "Withdraw Application" :
               "Save Note"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Content Reports overlay — mounts over the full UI */}
      {adminView === "content-reports" && (
        <div className="absolute inset-0 z-20 flex flex-col bg-background">
          <div className="h-16 px-4 flex items-center justify-between border-b border-border bg-card shrink-0">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setAdminView("applications")}
                title="Back to Applications"
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <div className="flex items-center gap-2 font-bold tracking-tight text-lg">
                <div className="w-8 h-8 bg-primary text-primary-foreground rounded flex items-center justify-center">
                  <Flag className="w-4 h-4" />
                </div>
                Content Reports
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setPasswordDialogOpen(true)}
                title="Change password"
              >
                <KeyRound className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={handleLogout}
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
          <div className="flex-1 overflow-hidden">
            <ContentReportsPanel />
          </div>
        </div>
      )}

      {adminView === "dating-photo-verification" && (
        <div className="absolute inset-0 z-20 flex flex-col bg-background">
          <div className="h-16 px-4 flex items-center justify-between border-b border-border bg-card shrink-0">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setAdminView("applications")}
                title="Back to Applications"
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <div className="flex items-center gap-2 font-bold tracking-tight text-lg">
                <div className="w-8 h-8 bg-primary text-primary-foreground rounded flex items-center justify-center">
                  <UserCheck className="w-4 h-4" />
                </div>
                Dating Photo Verification
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setPasswordDialogOpen(true)}
                title="Change password"
              >
                <KeyRound className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={handleLogout}
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
          <div className="flex-1 overflow-hidden">
            <DatingVerificationAdminPanel />
          </div>
        </div>
      )}

      {/* Sales Agents overlay — mounts over the full UI */}
      {adminView === "agents" && (
        <div className="absolute inset-0 z-20 flex flex-col bg-background">
          <div className="h-16 px-4 flex items-center justify-between border-b border-border bg-card shrink-0">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setAdminView("applications")}
                title="Back to Applications"
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <div className="flex items-center gap-2 font-bold tracking-tight text-lg">
                <div className="w-8 h-8 bg-primary text-primary-foreground rounded flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
                Sales Agents
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setPasswordDialogOpen(true)}
                title="Change password"
              >
                <KeyRound className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={handleLogout}
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
          <div className="flex-1 overflow-hidden">
            <AgentsPanel />
          </div>
        </div>
      )}

      {adminView === "intro-profiles" && (
        <div className="absolute inset-0 z-20 flex flex-col bg-background">
          <div className="h-16 px-4 flex items-center justify-between border-b border-border bg-card shrink-0">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setAdminView("applications")}
                title="Back to Applications"
              >
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <div className="flex items-center gap-2 font-bold tracking-tight text-lg">
                <div className="w-8 h-8 bg-primary text-primary-foreground rounded flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                Venue Introduction Profiles
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setPasswordDialogOpen(true)}
                title="Change password"
              >
                <KeyRound className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground"
                onClick={handleLogout}
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
          <div className="flex-1 overflow-hidden">
            <VenueIntroProfilesPanel />
          </div>
        </div>
      )}

      {adminView === "outreach-history" && (
        <div className="absolute inset-0 z-20 overflow-y-auto bg-background">
          <VenueOutreachHistoryPanel
            initialSearch={outreachHistorySearch}
            onClose={() => setAdminView("applications")}
          />
        </div>
      )}
    </div>
  );
}
