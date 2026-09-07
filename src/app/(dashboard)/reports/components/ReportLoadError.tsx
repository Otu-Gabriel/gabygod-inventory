import { Card, CardContent } from "@/components/ui/card";

export function ReportLoadError({ message }: { message: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-sm text-destructive">{message}</p>
      </CardContent>
    </Card>
  );
}
