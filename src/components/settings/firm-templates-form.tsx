"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";

type Template = {
  id: string;
  name: string;
  draftType: string;
  jurisdiction: string | null;
  boilerplate: string | null;
  isDefault: boolean;
};

export function FirmTemplatesForm({
  canEdit: initialCanEdit,
  initialTemplates,
}: {
  canEdit?: boolean;
  initialTemplates?: Template[];
}) {
  const [templates, setTemplates] = useState<Template[]>(initialTemplates ?? []);
  const [canEdit, setCanEdit] = useState(initialCanEdit ?? false);
  const [loading, setLoading] = useState(initialTemplates === undefined);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [draftType, setDraftType] = useState("COMPLAINT");
  const [boilerplate, setBoilerplate] = useState("");

  const load = async () => {
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/firm-templates", { credentials: "same-origin", headers });
      const data = await res.json();
      setTemplates(data.templates ?? []);
      if (typeof data.canEdit === "boolean") {
        setCanEdit(data.canEdit);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialTemplates !== undefined) {
      return;
    }
    let active = true;
    void (async () => {
      try {
        await load();
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialTemplates]);

  const create = async () => {
    if (!canEdit || !name.trim()) return;
    setSaving(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/firm-templates", {
        method: "POST",
        credentials: "same-origin",
        headers,
        body: JSON.stringify({
          name,
          draftType,
          boilerplate,
          sections: [{ heading: "CAPTION", body: "" }],
          isDefault: templates.length === 0,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "Failed");
      }
      const created = (await res.json().catch(() => ({}))) as {
        template?: Template;
      };
      setName("");
      setBoilerplate("");
      if (created.template) {
        setTemplates((prev) => [created.template!, ...prev]);
      } else {
        await load();
      }
      toast.success("Template saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save template");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!canEdit) return;
    const headers = await getAuthFetchHeaders();
    const res = await fetch(`/api/firm-templates/${id}`, {
      method: "DELETE",
      credentials: "same-origin",
      headers,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      toast.error(err.error ?? "Could not delete template");
      return;
    }
    setTemplates((prev) => prev.filter((item) => item.id !== id));
  };

  if (loading) return null;

  return (
    <div className="space-y-6">
      {canEdit ? (
        <div className="space-y-3 rounded-md border p-4">
          <Label>New firm template</Label>
          <Input placeholder="Name (e.g. Firm complaint boilerplate)" value={name} onChange={(e) => setName(e.target.value)} />
          <Select value={draftType} onValueChange={(v) => setDraftType(v ?? "COMPLAINT")}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="COMPLAINT">Complaint</SelectItem>
              <SelectItem value="ANSWER">Answer</SelectItem>
              <SelectItem value="MOTION">Motion</SelectItem>
              <SelectItem value="AMENDMENT">Amendment</SelectItem>
            </SelectContent>
          </Select>
          <Textarea
            rows={6}
            placeholder="Approved caption language, signature blocks, jury demand…"
            value={boilerplate}
            onChange={(e) => setBoilerplate(e.target.value)}
          />
          <Button type="button" className="w-full sm:w-auto" onClick={create} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
            Add template
          </Button>
        </div>
      ) : (
        <p className="rounded-xl border border-border bg-surface/60 px-4 py-3 text-xs text-muted-foreground">
          Approved firm templates are managed by organization admins and are
          automatically available when you draft pleadings.
        </p>
      )}

      {templates.length === 0 ? (
        <p className="text-sm text-muted-foreground">No firm templates saved yet.</p>
      ) : (
        <ul className="space-y-2">
          {templates.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 rounded border px-3 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium">{t.name}</p>
                <p className="text-xs text-muted-foreground">{t.draftType}{t.isDefault ? " • default" : ""}</p>
              </div>
              {canEdit && (
                <Button type="button" size="icon" variant="ghost" className="shrink-0" onClick={() => remove(t.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
