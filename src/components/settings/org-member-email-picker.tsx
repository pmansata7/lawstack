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

export function useOrgMembers(excludeEmail?: string) {
  const [members, setMembers] = useState<OrgMemberOption[]>([]);
  const [loading, setLoading] = useState(true);
  const exclude = excludeEmail?.trim().toLowerCase();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const headers = await getAuthFetchHeaders();
        const res = await fetch("/api/settings/members", {
          credentials: "same-origin",
          headers,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setMembers(
            (data.members ?? []).filter(
              (m: OrgMemberOption) =>
                !exclude || m.email.trim().toLowerCase() !== exclude,
            ),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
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