"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OrgMemberEmailInput } from "@/components/settings/org-member-email-picker";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

type Task = {
  id: string;
  title: string;
  assigneeEmail: string | null;
  claimElement: string | null;
  status: string;
};

export function CaseTasksPanel({
  caseId,
  currentUserEmail,
  initialTasks,
}: {
  caseId: string;
  currentUserEmail?: string;
  initialTasks?: Task[];
}) {
  const fetchOnMount = initialTasks === undefined;
  const [tasks, setTasks] = useState<Task[]>(initialTasks ?? []);
  const [title, setTitle] = useState("");
  const [assigneeEmail, setAssigneeEmail] = useState("");
  const [loading, setLoading] = useState(fetchOnMount);

  const load = async () => {
    const res = await fetch(`/api/cases/${caseId}/tasks`);
    if (!res.ok) return;
    const data = await res.json();
    setTasks(data.tasks ?? []);
  };

  useEffect(() => {
    if (!fetchOnMount) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/cases/${caseId}/tasks`);
        if (cancelled) return;
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        setTasks(data.tasks ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [caseId, fetchOnMount]);

  const addTask = async () => {
    if (!title.trim()) return;
    setLoading(true);
    try {
      const trimmedAssignee = assigneeEmail.trim();
      const res = await fetch(`/api/cases/${caseId}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          assigneeEmail: trimmedAssignee || null,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json().catch(() => ({}))) as { task?: Task };
      setTitle("");
      setAssigneeEmail("");
      if (data.task) {
        setTasks((prev) => [data.task!, ...prev]);
      } else {
        await load();
      }
      if (trimmedAssignee) {
        toast.success(`Task created and emailed to ${trimmedAssignee}`);
      }
    } catch {
      toast.error("Could not create task");
    } finally {
      setLoading(false);
    }
  };

  const toggleDone = async (task: Task) => {
    const status = task.status === "DONE" ? "OPEN" : "DONE";
    setTasks((prev) =>
      prev.map((item) => (item.id === task.id ? { ...item, status } : item)),
    );
    const res = await fetch(`/api/cases/${caseId}/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      await load();
    }
  };

  return (
    <div className="surface-card min-w-0 p-4 sm:p-5">
      <h3 className="font-heading text-base font-semibold tracking-[-0.015em] text-navy-950">
        Matter tasks
      </h3>
      <p className="mt-0.5 text-xs text-ink-500">
        Assign element gaps to teammates—they get an email with a link to this matter.
      </p>
      <div className="mt-3.5 space-y-2.5">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            className="min-w-0 flex-1 text-sm md:text-xs"
            placeholder="Task description"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Button
            type="button"
            size="sm"
            className="w-full shrink-0 gap-1.5 sm:h-9 sm:w-9 sm:gap-0 sm:px-0"
            aria-label="Add task"
            onClick={addTask}
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span className="sm:hidden">Add task</span>
          </Button>
        </div>
        <OrgMemberEmailInput
          placeholder="Assignee (teammate or email)"
          value={assigneeEmail}
          onValueChange={setAssigneeEmail}
          excludeEmail={currentUserEmail}
          className="h-10 min-w-0 text-sm md:h-9 md:text-xs"
        />
      </div>
      <ul className="mt-3.5 space-y-2">
        {tasks.map((task) => (
          <li
            key={task.id}
            className="flex items-start justify-between gap-2 rounded-xl bg-surface/75 px-3 py-2.5 text-sm"
          >
            <div className="min-w-0 flex-1">
              <button
                type="button"
                className="w-full break-words text-left font-medium text-navy-950"
                onClick={() => toggleDone(task)}
              >
                {task.title}
              </button>
              {task.assigneeEmail && (
                <p className="truncate text-[11.5px] text-ink-500">
                  Assigned to {task.assigneeEmail}
                </p>
              )}
            </div>
            <Badge
              variant={task.status === "DONE" ? "secondary" : "outline"}
              className="shrink-0"
            >
              {task.status}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}
