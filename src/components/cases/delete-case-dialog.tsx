"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { invalidateDashboardHomeCache } from "@/components/dashboard/dashboard-home-view";
import { invalidateMattersDirectoryCache } from "@/components/dashboard/matters-directory-view";
import { invalidateWorkspaceOrgMetrics } from "@/components/dashboard/use-workspace-org-metrics";

type DeleteCaseDialogProps = {
  caseId: string;
  caseTitle: string;
  redirectTo?: string | null;
  trigger?: React.ReactNode;
  variant?: "icon" | "button";
};

export function DeleteCaseDialog({
  caseId,
  caseTitle,
  redirectTo = "/dashboard",
  trigger,
  variant = "button",
}: DeleteCaseDialogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  const expectedTitle = caseTitle.trim();
  const canDelete = expectedTitle.length > 0 && confirm.trim() === expectedTitle;

  const handleOpen = () => {
    setHasOpened(true);
    setOpen(true);
  };

  const handleDelete = async () => {
    if (!canDelete) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/cases/${caseId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmTitle: confirm.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : "Delete failed",
        );
      }
      setOpen(false);
      setConfirm("");
      invalidateDashboardHomeCache(undefined, { deletedCaseId: caseId });
      invalidateMattersDirectoryCache({ deletedCaseId: caseId });
      invalidateWorkspaceOrgMetrics();
      toast.success("Case deleted");
      if (redirectTo && pathname !== redirectTo) {
        router.push(redirectTo);
      }
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setLoading(false);
    }
  };

  const defaultTrigger =
    variant === "icon" ? (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={handleOpen}
        className="h-8 w-8 shrink-0 text-ink-500 hover:bg-destructive/10 hover:text-destructive"
        aria-label="Delete case"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    ) : (
      <Button
        type="button"
        variant="outline"
        onClick={handleOpen}
        className="w-full border-destructive/30 text-destructive hover:bg-destructive/10 sm:w-auto"
      >
        <Trash2 className="mr-2 h-4 w-4" />
        Delete case
      </Button>
    );

  return (
    <>
      {trigger ? (
        <span onClick={handleOpen} className="inline-flex">
          {trigger}
        </span>
      ) : (
        defaultTrigger
      )}
      {hasOpened ? (
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) setConfirm("");
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Delete this case?</DialogTitle>
              <DialogDescription>
                This permanently removes the matter, facts, evidence, analyses, and
                drafts. Storage files linked to this case are removed when possible.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-2">
              <p className="break-words text-sm text-ink-600">
                Type{" "}
                <span className="font-semibold text-navy-950">{expectedTitle}</span>{" "}
                to confirm.
              </p>
              <Label htmlFor={`delete-confirm-${caseId}`} className="sr-only">
                Confirm case title
              </Label>
              <Input
                id={`delete-confirm-${caseId}`}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder={expectedTitle}
                autoComplete="off"
                disabled={loading}
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={!canDelete || loading}
                onClick={handleDelete}
              >
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Delete permanently
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
