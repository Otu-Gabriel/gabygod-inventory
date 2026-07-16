"use client";

import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { AddEmployeeModal } from "./AddEmployeeModal";
import { useRouter } from "next/navigation";
import {
  dashboardPageHeaderClass,
  dashboardPageHeaderActionsClass,
} from "@/lib/dashboard-card";

interface EmployeesHeaderProps {
  canCreate: boolean;
  onEmployeeCreated?: () => void;
}

export function EmployeesHeader({
  canCreate,
  onEmployeeCreated,
}: EmployeesHeaderProps) {
  const router = useRouter();

  const handleSuccess = () => {
    router.refresh();
    onEmployeeCreated?.();
  };

  return (
    <div className={dashboardPageHeaderClass}>
      <div className="min-w-0">
        <h1 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
          Employees
        </h1>
        <p className="text-muted-foreground">Manage your employees</p>
      </div>
      {canCreate && (
        <div className={dashboardPageHeaderActionsClass}>
        <AddEmployeeModal onSuccess={handleSuccess}>
          <Button className="w-full sm:w-auto">
            <Plus className="mr-2 h-4 w-4" />
            Add Employee
          </Button>
        </AddEmployeeModal>
        </div>
      )}
    </div>
  );
}
