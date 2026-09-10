"use client";

import { useRef } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ProductImagePickerProps {
  id?: string;
  label?: string;
  preview: string | null;
  onFileSelect: (file: File) => void;
  onRemove: () => void;
}

export function ProductImagePicker({
  id = "product-image",
  label = "Product Image",
  preview,
  onFileSelect,
  onRemove,
}: ProductImagePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleRemove = () => {
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    onRemove();
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/*"
        className="cursor-pointer"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFileSelect(file);
        }}
      />
      {preview ? (
        <div className="relative mt-2 h-32 w-32 overflow-hidden rounded-md bg-muted">
          <img
            src={preview}
            alt="Product preview"
            className="h-full w-full object-cover"
          />
          <Button
            type="button"
            variant="destructive"
            size="icon"
            className="absolute right-1 top-1 h-6 w-6 rounded-full shadow-md"
            onClick={handleRemove}
            aria-label="Remove product image"
            title="Remove image"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
