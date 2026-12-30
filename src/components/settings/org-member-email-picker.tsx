"use client";

import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";

export type OrgMemberOption = {
  userId: string;
  email: string;
  role: string;
};

interface OrgMemberEmailInputProps {
  value: string;
  onValueChange: (email: string) => void;
  placeholder?: string;
  excludeEmail?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

const ORG_MEMBERS_TTL_MS = 60_000;
let cachedOrgMembers: {
  members: OrgMemberOption[];
  expiresAt: number;
} | null = null;
let inflightOrgMembers: Promise<OrgMemberOption[] | null> | null = null;

export function invalidateOrgMembersCache(): void {
  cachedOrgMembers = null;
  inflightOrgMembers = null;
}

function readFreshOrgMembers(): OrgMemberOption[] | null {
  if (!cachedOrgMembers) return null;
  if (cachedOrgMembers.expiresAt <= Date.now()) {
    cachedOrgMembers = null;
    return null;
  }
  return cachedOrgMembers.members;
}

function fetchOrgMembersCached(): Promise<OrgMemberOption[] | null> {
  const cached = readFreshOrgMembers();
  if (cached) return Promise.resolve(cached);
  if (inflightOrgMembers) return inflightOrgMembers;

  inflightOrgMembers = (async () => {
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/settings/members", {
        credentials: "same-origin",
        headers,
      });
      if (!res.ok) return null;
      const data = await res.json();
      const list = (data.members ?? []) as OrgMemberOption[];
      cachedOrgMembers = {
        members: list,
        expiresAt: Date.now() + ORG_MEMBERS_TTL_MS,
      };
      return list;
    } catch {
      return null;
    } finally {
      inflightOrgMembers = null;
    }
  })();

  return inflightOrgMembers;
}

function filterMembers(
  list: OrgMemberOption[],
  exclude?: string,
): OrgMemberOption[] {
  if (!exclude) return list;
  return list.filter((m) => m.email.trim().toLowerCase() !== exclude);
}

export function useOrgMembers(excludeEmail?: string) {
  const exclude = excludeEmail?.trim().toLowerCase();
  const [members, setMembers] = useState<OrgMemberOption[]>(() => {
    const cached = readFreshOrgMembers();
    return cached ? filterMembers(cached, exclude) : [];
  });
  const [loading, setLoading] = useState(() => readFreshOrgMembers() === null);

  useEffect(() => {
    let cancelled = false;
    void fetchOrgMembersCached().then((list) => {
      if (!cancelled) {
        if (list) {
          setMembers(filterMembers(list, exclude));
        }
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [exclude]);

  return { members, loading };
}

/** Email input with org-member suggestions (type or pick from datalist). */
export function OrgMemberEmailInput({
  value,
  onValueChange,
  placeholder = "Teammate email — pick from list or type @mention in comments",
  excludeEmail,
  disabled,
  className,
  id,
}: OrgMemberEmailInputProps) {
  const autoId = useId();
  const listId = `${autoId}-org-members`;
  const { members, loading } = useOrgMembers(excludeEmail);

  return (
    <>
      <Input
        id={id}
        type="email"
        list={members.length > 0 ? listId : undefined}
        placeholder={loading ? "Loading team…" : placeholder}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        disabled={disabled || loading}
        className={className}
      />
      {members.length > 0 && (
        <datalist id={listId}>
          {members.map((m) => (
            <option key={m.userId} value={m.email} />
          ))}
        </datalist>
      )}
    </>
  );
}