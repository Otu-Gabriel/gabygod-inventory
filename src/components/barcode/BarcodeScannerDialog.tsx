"use client";

import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Camera, Loader2 } from "lucide-react";

type ScannerControls = { stop: () => void };

type BarcodeScannerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onScan: (code: string) => void;
  title?: string;
  description?: string;
};

export function BarcodeScannerDialog({
  open,
  onOpenChange,
  onScan,
  title = "Scan barcode",
  description = "Point the camera at the product barcode. Scanning stops automatically when a code is read.",
}: BarcodeScannerDialogProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<ScannerControls | null>(null);
  const handledRef = useRef(false);
  const onScanRef = useRef(onScan);
  const onOpenChangeRef = useRef(onOpenChange);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onScanRef.current = onScan;
    onOpenChangeRef.current = onOpenChange;
  }, [onScan, onOpenChange]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    handledRef.current = false;
    setError(null);
    setStarting(true);

    const start = async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (cancelled) return;

        const reader = new BrowserMultiFormatReader();
        const video = videoRef.current;
        if (!video) {
          setError("Camera preview is unavailable.");
          setStarting(false);
          return;
        }

        const controls = await reader.decodeFromVideoDevice(
          undefined,
          video,
          (result, _err, scanControls) => {
            if (!result || handledRef.current || cancelled) return;
            const text = result.getText()?.trim();
            if (!text) return;
            handledRef.current = true;
            try {
              scanControls.stop();
            } catch {
              /* ignore */
            }
            onScanRef.current(text);
            onOpenChangeRef.current(false);
          }
        );

        if (cancelled) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
        setStarting(false);
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Could not start the camera.";
        if (/Permission|NotAllowed|denied/i.test(message)) {
          setError(
            "Camera permission was denied. Allow camera access, or type the code manually."
          );
        } else if (/NotFound|DevicesNotFound|no.*device/i.test(message)) {
          setError("No camera was found on this device.");
        } else {
          setError(message);
        }
        setStarting(false);
      }
    };

    void start();

    return () => {
      cancelled = true;
      try {
        controlsRef.current?.stop();
      } catch {
        /* ignore */
      }
      controlsRef.current = null;
      const stream = videoRef.current?.srcObject;
      if (stream instanceof MediaStream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Camera className="h-5 w-5" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="relative overflow-hidden rounded-lg border bg-black">
          <video
            ref={videoRef}
            className="aspect-[4/3] w-full object-cover"
            muted
            playsInline
            autoPlay
          />
          {starting ? (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-sm text-white">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Starting camera…
            </div>
          ) : null}
        </div>

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Hold steady. Works with phone or laptop cameras; USB barcode guns
            can still type into the SKU/search field.
          </p>
        )}

        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
