"use client";



import { useState } from "react";

import { useRouter } from "next/navigation";

import {

  Dialog,

  DialogContent,

  DialogDescription,

  DialogFooter,

  DialogHeader,

  DialogTitle,

  DialogTrigger,

} from "@/components/ui/dialog";

import { Button } from "@/components/ui/button";

import { Input } from "@/components/ui/input";

import { Label } from "@/components/ui/label";

import { Textarea } from "@/components/ui/textarea";

import { Loader2 } from "lucide-react";

import { toast } from "sonner";

import { resolveSnapshotPeriod } from "@/lib/snapshot-period";



export type SnapshotDialogKind = "inventory" | "combined";



interface TakeSnapshotDialogProps {

  children: React.ReactNode;

  kind?: SnapshotDialogKind;

  defaultName?: string;

  startDate?: string;

  endDate?: string;

  onCreated?: (snapshotId: string) => void;

  /** Branch id or `all` for consolidated; defaults to active branch on server. */
  branchId?: string;

}



function defaultNameForKind(

  kind: SnapshotDialogKind,

  startDate?: string,

  endDate?: string

) {

  const capturedLabel = new Date().toLocaleString(undefined, {

    dateStyle: "medium",

    timeStyle: "short",

  });



  if (kind === "combined") {

    const period = resolveSnapshotPeriod({ startDate, endDate });

    return `Business snapshot · ${capturedLabel} · ${period.label}`;

  }



  return `Inventory snapshot · ${capturedLabel}`;

}



export function TakeSnapshotDialog({

  children,

  kind = "inventory",

  defaultName,

  startDate,

  endDate,

  onCreated,

  branchId,

}: TakeSnapshotDialogProps) {

  const router = useRouter();

  const [open, setOpen] = useState(false);

  const [name, setName] = useState(defaultName ?? "");

  const [note, setNote] = useState("");

  const [submitting, setSubmitting] = useState(false);



  const isCombined = kind === "combined";

  const period = resolveSnapshotPeriod({ startDate, endDate });



  const handleOpenChange = (next: boolean) => {

    setOpen(next);

    if (next) {

      setName(defaultName ?? defaultNameForKind(kind, startDate, endDate));

    }

  };



  const handleSubmit = async (event: React.FormEvent) => {

    event.preventDefault();

    const trimmedName = name.trim();

    if (!isCombined && !trimmedName) {

      toast.error("Snapshot name is required");

      return;

    }



    setSubmitting(true);

    try {

      const response = await fetch("/api/snapshots", {

        method: "POST",

        headers: { "Content-Type": "application/json" },

        body: JSON.stringify({

          type: kind,

          name: trimmedName || undefined,

          note: note.trim() || null,

          startDate: startDate || undefined,

          endDate: endDate || undefined,

          branchId: branchId || undefined,

        }),

      });

      const data = await response.json();

      if (!response.ok) {

        throw new Error(data.error || "Failed to create snapshot");

      }



      toast.success(

        isCombined ? "Business snapshot saved" : "Inventory snapshot saved"

      );

      setOpen(false);

      setNote("");

      onCreated?.(data.snapshot.id);

      router.push(`/snapshots/${data.snapshot.id}`);

      router.refresh();

    } catch (error) {

      toast.error(

        error instanceof Error ? error.message : "Failed to create snapshot"

      );

    } finally {

      setSubmitting(false);

    }

  };



  return (

    <Dialog open={open} onOpenChange={handleOpenChange}>

      <DialogTrigger asChild>{children}</DialogTrigger>

      <DialogContent className="sm:max-w-md">

        <DialogHeader>

          <DialogTitle>

            {isCombined ? "Take business snapshot" : "Take inventory snapshot"}

          </DialogTitle>

          <DialogDescription>

            {isCombined ? (

              <>

                Save summary cards for sales, financial, and inventory at this

                moment. Sales and financial figures use{" "}

                <span className="font-medium text-foreground">

                  {period.label}

                </span>

                . Inventory reflects stock on hand at capture time.

              </>

            ) : (

              <>

                Save a point-in-time copy of current stock, values, and product

                counts for later review or comparison.

              </>

            )}

          </DialogDescription>

        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">

          <div className="space-y-2">

            <Label htmlFor="snapshot-name">

              Name{isCombined ? " (optional)" : ""}

            </Label>

            <Input

              id="snapshot-name"

              value={name}

              onChange={(e) => setName(e.target.value)}

              placeholder={

                isCombined ? "Month-end March 2026" : "Month-end March 2026"

              }

              required={!isCombined}

            />

          </div>

          <div className="space-y-2">

            <Label htmlFor="snapshot-note">Note (optional)</Label>

            <Textarea

              id="snapshot-note"

              value={note}

              onChange={(e) => setNote(e.target.value)}

              placeholder="Before stocktake, after import…"

              rows={3}

            />

          </div>

          <DialogFooter>

            <Button

              type="button"

              variant="outline"

              onClick={() => setOpen(false)}

              disabled={submitting}

            >

              Cancel

            </Button>

            <Button type="submit" disabled={submitting}>

              {submitting ? (

                <>

                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                  Saving…

                </>

              ) : (

                "Save snapshot"

              )}

            </Button>

          </DialogFooter>

        </form>

      </DialogContent>

    </Dialog>

  );

}


