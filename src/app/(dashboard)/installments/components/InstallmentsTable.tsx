"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { appendActiveBranchId } from "@/lib/branch-fetch-params";
import { useActiveBranchChangedRefetch } from "@/hooks/useActiveBranchChangedRefetch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";
import { DollarSign, Eye } from "lucide-react";
import { RecordPaymentModal } from "./RecordPaymentModal";
import { InstallmentDetailsModal } from "./InstallmentDetailsModal";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import { hasPermission } from "@/lib/permissions";
import { CardTableSkeleton } from "@/components/ui/table-skeletons";
import { formatSaleNumberShort } from "@/lib/sale-number";
import { toast } from "sonner";
import {
  dashboardSectionCardClass,
  dashboardFilteredTableContentClass,
} from "@/lib/dashboard-card";
import {
  TablePaginationBar,
  DEFAULT_TABLE_PAGE_SIZE,
} from "@/components/dashboard/TablePaginationBar";

const INSTALLMENT_COLUMN_LABELS = [
  "Sale Number",
  "Customer",
  "Total Amount",
  "Paid",
  "Remaining",
  "Installments",
  "Status",
  "Next Payment",
  "Actions",
];

interface InstallmentPlan {
  id: string;
  sale: {
    saleNumber: string;
    customerName: string;
    customerEmail: string | null;
    customerPhone: string | null;
    totalAmount: number;
    branch?: { id: string; name: string } | null;
  };
  totalAmount: number;
  downPayment: number;
  remainingAmount: number;
  numberOfInstallments: number;
  installmentAmount: number;
  frequency: string;
  startDate: string;
  status: string;
  statistics: {
    totalPaid: number;
    remainingAmount: number;
    paidInstallments: number;
    remainingInstallments: number;
    overduePayments: number;
    nextPaymentDue: string | null;
  };
}

interface InstallmentsTableProps {
  filters: {
    search: string;
    status: string;
  };
  branchId?: string;
  consolidatedView?: boolean;
  onDataChanged?: () => void;
  initialData?: {
    plans: InstallmentPlan[];
    pagination?: {
      total?: number;
      totalPages?: number;
    };
  } | null;
  initialActiveBranchId?: string;
}

export function InstallmentsTable({
  filters,
  branchId,
  consolidatedView = false,
  onDataChanged,
  initialData,
  initialActiveBranchId: _initialActiveBranchId = "",
}: InstallmentsTableProps) {
  const formatCurrency = useCurrency();
  const { data: session } = useSession();
  const [plans, setPlans] = useState<InstallmentPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const seededBranchRef = useRef(branchId);

  useEffect(() => {
    if (!branchId || branchId === seededBranchRef.current) return;
    seededBranchRef.current = branchId;
    setPage(1);
  }, [branchId]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [totalPages, setTotalPages] = useState(
    initialData?.pagination?.totalPages || 1
  );
  const [totalCount, setTotalCount] = useState(
    initialData?.pagination?.total || 0
  );
  const [selectedPlan, setSelectedPlan] = useState<InstallmentPlan | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canRecordPayment =
    session?.user?.permissions &&
    hasPermission(session.user.permissions, Permission.RECORD_PAYMENTS);

  const fetchPlans = useCallback(
    async (options?: { useCookieOnly?: boolean }) => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        page: page.toString(),
        limit: String(pageSize),
      });
      if (filters.search) params.append("search", filters.search);
      if (filters.status) params.append("status", filters.status);
      appendActiveBranchId(params, branchId, options);

      const response = await fetch(`/api/installments?${params.toString()}`);
      const data = await response.json();
      if (!response.ok) {
        const message = data.error || "Failed to load installments";
        setError(message);
        setPlans([]);
        setTotalPages(1);
        setTotalCount(0);
        toast.error(message);
        return;
      }
      setPlans(data.plans || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotalCount(data.pagination?.total || 0);
    } catch (error) {
      console.error("Error fetching installments:", error);
      const message = "Failed to load installments";
      setError(message);
      setPlans([]);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  },
  [page, pageSize, filters, branchId]);

  useEffect(() => {
    if (!branchId) return;
    void fetchPlans();
  }, [branchId, page, pageSize, filters, fetchPlans]);

  useActiveBranchChangedRefetch(fetchPlans);

  const getStatusBadge = (status: string, overdueCount: number) => {
    if (status === "completed") {
      return <Badge className="bg-green-500/10 text-green-600 border-green-500/20">Completed</Badge>;
    }
    if (status === "defaulted") {
      return <Badge className="bg-red-500/10 text-red-600 border-red-500/20">Defaulted</Badge>;
    }
    if (overdueCount > 0) {
      return <Badge className="bg-orange-500/10 text-orange-600 border-orange-500/20">Overdue</Badge>;
    }
    return <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/20">Active</Badge>;
  };

  const handleRecordPayment = (plan: InstallmentPlan) => {
    setSelectedPlan(plan);
    setPaymentOpen(true);
  };

  const handleViewDetails = (plan: InstallmentPlan) => {
    setSelectedPlan(plan);
    setDetailsOpen(true);
  };

  const showBranchColumn = consolidatedView;
  const tableColCount = showBranchColumn ? 10 : 9;

  if (loading && !branchId) {
    return (
      <CardTableSkeleton
        columnCount={tableColCount}
        rowCount={8}
        columnLabels={
          showBranchColumn
            ? [...INSTALLMENT_COLUMN_LABELS.slice(0, 2), "Branch", ...INSTALLMENT_COLUMN_LABELS.slice(2)]
            : INSTALLMENT_COLUMN_LABELS
        }
      />
    );
  }

  if (loading) {
    return (
      <CardTableSkeleton
        columnCount={tableColCount}
        rowCount={8}
        columnLabels={
          showBranchColumn
            ? [...INSTALLMENT_COLUMN_LABELS.slice(0, 2), "Branch", ...INSTALLMENT_COLUMN_LABELS.slice(2)]
            : INSTALLMENT_COLUMN_LABELS
        }
      />
    );
  }

  return (
    <>
      <Card className={dashboardSectionCardClass}>
        <CardContent className={dashboardFilteredTableContentClass}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Sale Number</TableHead>
                <TableHead>Customer</TableHead>
                {showBranchColumn ? <TableHead>Branch</TableHead> : null}
                <TableHead>Total Amount</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Remaining</TableHead>
                <TableHead>Installments</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Next Payment</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {plans.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={tableColCount} className="text-center py-8 text-muted-foreground">
                    {error || "No installment plans found"}
                  </TableCell>
                </TableRow>
              ) : (
                plans.map((plan) => (
                  <TableRow key={plan.id}>
                    <TableCell
                      className="font-medium tabular-nums"
                      title={plan.sale.saleNumber}
                    >
                      {formatSaleNumberShort(plan.sale.saleNumber)}
                    </TableCell>
                    <TableCell>
                      <div>
                        <div className="font-medium">{plan.sale.customerName}</div>
                        {plan.sale.customerPhone && (
                          <div className="text-sm text-muted-foreground">
                            {plan.sale.customerPhone}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    {showBranchColumn ? (
                      <TableCell>{plan.sale.branch?.name ?? "—"}</TableCell>
                    ) : null}
                    <TableCell>{formatCurrency(plan.totalAmount)}</TableCell>
                    <TableCell>
                      {formatCurrency(plan.statistics.totalPaid)}
                    </TableCell>
                    <TableCell>
                      {formatCurrency(plan.statistics.remainingAmount)}
                    </TableCell>
                    <TableCell>
                      {plan.statistics.paidInstallments} / {plan.numberOfInstallments}
                    </TableCell>
                    <TableCell>
                      {getStatusBadge(plan.status, plan.statistics.overduePayments)}
                    </TableCell>
                    <TableCell>
                      {plan.statistics.nextPaymentDue
                        ? formatDate(plan.statistics.nextPaymentDue)
                        : "N/A"}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleViewDetails(plan)}
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {canRecordPayment && plan.status !== "completed" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRecordPayment(plan)}
                          >
                            <DollarSign className="mr-2 h-4 w-4" />
                            Pay
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <TablePaginationBar
            page={page}
            totalPages={totalPages}
            pageSize={pageSize}
            totalCount={totalCount}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </CardContent>
      </Card>

      {selectedPlan && (
        <>
          <RecordPaymentModal
            open={paymentOpen}
            onOpenChange={setPaymentOpen}
            plan={selectedPlan}
            onPaymentRecorded={() => {
              fetchPlans();
              onDataChanged?.();
            }}
          />
          <InstallmentDetailsModal
            open={detailsOpen}
            onOpenChange={setDetailsOpen}
            planId={selectedPlan.id}
          />
        </>
      )}
    </>
  );
}

