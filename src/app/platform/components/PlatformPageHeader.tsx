import { ReactNode } from "react";

interface PlatformPageHeaderProps {
  title: string;
  description?: string;
  children?: ReactNode;
}

export function PlatformPageHeader({
  title,
  description,
  children,
}: PlatformPageHeaderProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </div>
  );
}
