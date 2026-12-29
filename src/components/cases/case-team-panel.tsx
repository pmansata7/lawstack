"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { formatOrgRoleDisplay } from "@/lib/auth/roles";

type Collaborator = {
  id: string;
  userId: string;
  email: string;
  permission: string;
};

type Member = {
  userId: string;
  email: string;
  role: string;
};

type TeamSnapshot = {
  collaborators: Collaborator[];
  members: Member[];
  memberCount?: number;
};

export function CaseTeamPanel({
  caseId,
  initialTeam,
}: {
  caseId: string;
  initialTeam?: TeamSnapshot;
}) {
  const fetchOnMount = initialTeam === undefined;
  const [collaborators, setCollaborators] = useState<Collaborator[]>(
    initialTeam?.collaborators ?? [],
  );
  const [members, setMembers] = useState<Member[]>(
    initialTeam?.members ?? [],
  );
  const [panelLoading, setPanelLoading] = useState(fetchOnMount);
  const [addUserId, setAddUserId] = useState("");
  const [busy, setBusy] = useState(false);
  const [membersLoading, setMembersLoading] = useState(false);

  const orgMemberCount = initialTeam?.memberCount ?? members.length;

  const load = async () => {
    const res = await fetch(`/api/cases/${caseId}/collaborators`);
    if (!res.ok) return;
    const data = await res.json();
    setCollaborators(data.collaborators ?? []);
    setMembers(data.members ?? []);
  };

  useEffect(() => {
    if (!fetchOnMount) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/cases/${caseId}/collaborators`);
        if (cancelled) return;
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        setCollaborators(data.collaborators ?? []);
        setMembers(data.members ?? []);
      } finally {
        if (!cancelled) setPanelLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [caseId, fetchOnMount]);

  const ensureMembersForPicker = async () => {
    if (members.length > 0 || membersLoading) return;
    setMembersLoading(true);
    try {
      await load();
    } finally {
      setMembersLoading(false);
    }
  };

  const onTeam = new Set(collaborators.map((c) => c.userId));
  const available = members.filter((m) => !onTeam.has(m.userId));
  const canAddTeammate =
    orgMemberCount > 1 &&
    (members.length === 0 || available.length > 0);

  const addTeammate = async () => {
    if (!addUserId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/cases/${caseId}/collaborators`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: addUserId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not add teammate");
      setAddUserId("");
      if (data.collaborator) {
        setCollaborators((prev) => {
          const exists = prev.some(
            (c) => c.userId === data.collaborator.userId,
          );
          return exists ? prev : [...prev, data.collaborator];
        });
      } else {
        await load();
      }
      toast.success("Teammate added to this matter");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not add teammate",
      );
    } finally {
      setBusy(false);
    }
  };

  const removeTeammate = async (userId: string) => {
    setBusy(true);
    try {
      const res = await fetch(
        `/api/cases/${caseId}/collaborators?userId=${encodeURIComponent(userId)}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error("Could not remove teammate");
      setCollaborators((prev) => prev.filter((c) => c.userId !== userId));
      toast.success("Removed from matter team");
    } catch {
      toast.error("Could not remove teammate");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="surface-card min-w-0 p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Users className="h-4 w-4 text-brand-600" />
        <h3 className="font-heading text-base font-semibold tracking-[-0.015em] text-navy-950">
          Matter team
        </h3>
      </div>
      <p className="mt-0.5 text-xs text-ink-500">
        Grant access here so teammates can open this matter. Add co-counsel and
        paralegals you work with so the active team is visible when you
        collaborate on drafts.
      </p>

      {orgMemberCount <= 1 && (
        <p className="mt-3 rounded-lg bg-surface/80 px-3 py-2 text-xs text-ink-600">
          You&apos;re the only person in {members[0]?.email ? "the org" : "this workspace"} so far.{" "}
          <a href="/settings/team" className="font-medium text-brand-700 underline-offset-2 hover:underline">
            Invite a teammate
          </a>{" "}
          to share matters and tag them in brief comments.
        </p>
      )}

      {panelLoading ? (
        <div
          className="mt-3.5 flex items-center gap-2 text-xs text-ink-500"
          aria-busy
        >
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Loading team…
        </div>
      ) : (
        <>
      <ul className="mt-3.5 space-y-2">
        {collaborators.length === 0 ? (
          <li className="text-xs text-ink-500">
            No teammates assigned—only you (and Org Admins) can open this matter.
          </li>
        ) : (
          collaborators.map((c) => {
            const member = members.find((m) => m.userId === c.userId);
            return (
              <li
                key={c.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-surface/75 px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-navy-950">{c.email}</p>
                  {member && (
                    <p className="text-[11px] text-ink-500">
                      {formatOrgRoleDisplay(member.role)}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0"
                  disabled={busy}
                  aria-label={`Remove ${c.email} from matter team`}
                  onClick={() => void removeTeammate(c.userId)}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </li>
            );
          })
        )}
      </ul>

      {canAddTeammate && (
        <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="min-w-0 w-full sm:flex-1">
            <Select
              value={addUserId}
              onValueChange={(v: string | null) => setAddUserId(v ?? "")}
              onOpenChange={(open) => {
                if (open) void ensureMembersForPicker();
              }}
              disabled={busy}
            >
              <SelectTrigger className="h-9 w-full min-w-0 max-w-full text-xs">
                <SelectValue placeholder="Add org teammate…" />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false} side="bottom">
                {membersLoading ? (
                  <p className="px-2 py-1.5 text-xs text-ink-500">Loading teammates…</p>
                ) : (
                  available.map((m) => (
                    <SelectItem key={m.userId} value={m.userId}>
                      {m.email} · {formatOrgRoleDisplay(m.role)}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            size="sm"
            className="w-full shrink-0 sm:w-auto"
            disabled={busy || !addUserId}
            onClick={() => void addTeammate()}
          >
            {busy ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserPlus className="mr-1.5 h-3.5 w-3.5" />
            )}
            Add
          </Button>
        </div>
      )}

      {collaborators.length > 0 && (
        <Badge variant="outline" className="mt-3 text-[10px]">
          {collaborators.length} on matter team
        </Badge>
      )}
        </>
      )}
    </div>
  );
}