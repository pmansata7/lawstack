"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getAuthFetchHeaders } from "@/lib/auth/auth-fetch-headers";
import { cn } from "@/lib/utils";

interface ExampleCaseButtonProps {
  label?: string;
  variant?: "default" | "outline" | "secondary" | "ghost" | "link";
  size?: "default" | "xs" | "sm" | "lg";
  className?: string;
  icon?: React.ReactNode;
  onSuccess?: () => void;
}

export function ExampleCaseButton({
  label = "Load example matter",
  variant = "outline",
  size = "default",
  className,
  icon,
  onSuccess,
}: ExampleCaseButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleLoadExample = async () => {
    setLoading(true);
    try {
      const headers = await getAuthFetchHeaders();
      const res = await fetch("/api/onboarding/example-case", {
        method: "POST",
        credentials: "same-origin",
        headers,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to create example matter");
      }
      toast.success("Example matter ready", {
        description:
          "Smith v. Acme Corp. is loaded with facts, witnesses, exhibits, and damages.",
      });
      onSuccess?.();
      router.push(`/cases/${json.caseId}/facts`);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not load example matter",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={loading}
      onClick={handleLoadExample}
      className={cn(className)}
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        icon ?? null
      )}
      {label}
    </Button>
  );
}
