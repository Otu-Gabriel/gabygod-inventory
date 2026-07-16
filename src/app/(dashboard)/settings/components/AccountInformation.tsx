"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatDate, cn } from "@/lib/utils";
import { useCurrency } from "@/hooks/useCurrency";
import { Loader2, Shield, User, Mail, Calendar, TrendingUp, DollarSign, Link as LinkIcon } from "lucide-react";
import { useSession } from "next-auth/react";
import { Permission } from "@prisma/client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  dashboardFormCardClass,
  dashboardFormCardContentClass,
  dashboardFormCardDescriptionClass,
  dashboardFormCardHeaderClass,
  dashboardFormCardTitleClass,
  dashboardKpiCardClass,
  dashboardKpiCardContentClass,
  dashboardKpiCardHeaderClass,
  dashboardKpiSubtextClass,
  dashboardKpiCardTitleClass,
  dashboardKpiIconClass,
  dashboardKpiValueClass,
  dashboardKpiGridClass,
  dashboardPageSpacingClass,
} from "@/lib/dashboard-card";

interface AccountInfo {
  id: string;
  name: string;
  email: string;
  role: string;
  permissions: Permission[];
  createdAt: string;
  updatedAt: string;
  statistics: {
    salesCount: number;
    totalRevenue: number;
  };
}

export function AccountInformation() {
  const formatCurrency = useCurrency();
  const { data: session } = useSession();
  const [loading, setLoading] = useState(true);
  const [accountInfo, setAccountInfo] = useState<AccountInfo | null>(null);

  useEffect(() => {
    fetchAccountInfo();
  }, []);

  const fetchAccountInfo = async () => {
    try {
      setLoading(true);
      const response = await fetch("/api/settings/profile");
      if (response.ok) {
        const data = await response.json();
        setAccountInfo(data);
      }
    } catch (error) {
      console.error("Error fetching account info:", error);
    } finally {
      setLoading(false);
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case "ADMIN":
        return "bg-red-500/10 text-red-600 border-red-500/20";
      case "MANAGER":
        return "bg-blue-500/10 text-blue-600 border-blue-500/20";
      case "EMPLOYEE":
        return "bg-green-500/10 text-green-600 border-green-500/20";
      default:
        return "bg-gray-500/10 text-gray-600 border-gray-500/20";
    }
  };

  const getPermissionCategory = (permission: Permission) => {
    if (permission === Permission.FULL_ACCESS) return "System";
    if (permission.toString().startsWith("VIEW_")) return "View";
    if (permission.toString().startsWith("CREATE_")) return "Create";
    if (permission.toString().startsWith("EDIT_")) return "Edit";
    if (permission.toString().startsWith("DELETE_")) return "Delete";
    return "Other";
  };

  const groupedPermissions = accountInfo?.permissions.reduce((acc, perm) => {
    const category = getPermissionCategory(perm);
    if (!acc[category]) acc[category] = [];
    acc[category].push(perm);
    return acc;
  }, {} as Record<string, Permission[]>) || {};

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!accountInfo) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-muted-foreground">Failed to load account information</p>
        </CardContent>
      </Card>
    );
  }

  const canManageUsers = session?.user?.permissions?.includes(Permission.MANAGE_USERS) ||
    session?.user?.permissions?.includes(Permission.FULL_ACCESS);

  return (
    <div className={dashboardPageSpacingClass}>
      {/* Account Overview Cards */}
      <div className={dashboardKpiGridClass}>
        <Card className={dashboardKpiCardClass}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle className={dashboardKpiCardTitleClass}>Role</CardTitle>
            <div className={cn(dashboardKpiIconClass, "flex items-center justify-center rounded-md bg-muted/60")}>
              <Shield className="h-3 w-3 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={dashboardKpiValueClass}>{accountInfo.role}</div>
            <Badge className={cn("mt-1", getRoleBadgeColor(accountInfo.role))}>
              {accountInfo.role}
            </Badge>
          </CardContent>
        </Card>

        <Card className={dashboardKpiCardClass}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle className={dashboardKpiCardTitleClass}>Total Sales</CardTitle>
            <div className={cn(dashboardKpiIconClass, "flex items-center justify-center rounded-md bg-muted/60")}>
              <TrendingUp className="h-3 w-3 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={dashboardKpiValueClass}>{accountInfo.statistics.salesCount}</div>
            <p className={dashboardKpiSubtextClass}>Sales transactions</p>
          </CardContent>
        </Card>

        <Card className={dashboardKpiCardClass}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle className={dashboardKpiCardTitleClass}>Total Revenue</CardTitle>
            <div className={cn(dashboardKpiIconClass, "flex items-center justify-center rounded-md bg-muted/60")}>
              <DollarSign className="h-3 w-3 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={dashboardKpiValueClass}>
              {formatCurrency(accountInfo.statistics.totalRevenue)}
            </div>
            <p className={dashboardKpiSubtextClass}>From your sales</p>
          </CardContent>
        </Card>

        <Card className={dashboardKpiCardClass}>
          <CardHeader className={dashboardKpiCardHeaderClass}>
            <CardTitle className={dashboardKpiCardTitleClass}>Permissions</CardTitle>
            <div className={cn(dashboardKpiIconClass, "flex items-center justify-center rounded-md bg-muted/60")}>
              <Shield className="h-3 w-3 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent className={dashboardKpiCardContentClass}>
            <div className={dashboardKpiValueClass}>{accountInfo.permissions.length}</div>
            <p className={dashboardKpiSubtextClass}>Active permissions</p>
          </CardContent>
        </Card>
      </div>

      {/* Account Details */}
      <Card className={dashboardFormCardClass}>
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={dashboardFormCardTitleClass}>Account Details</CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Your account information and statistics
          </CardDescription>
        </CardHeader>
        <CardContent className={dashboardFormCardContentClass}>
          <Table>
            <TableBody>
              <TableRow>
                <TableCell className="font-medium flex items-center gap-2">
                  <User className="h-4 w-4 text-muted-foreground" />
                  Name
                </TableCell>
                <TableCell>{accountInfo.name}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="font-medium flex items-center gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  Email
                </TableCell>
                <TableCell>{accountInfo.email}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="font-medium flex items-center gap-2">
                  <Shield className="h-4 w-4 text-muted-foreground" />
                  Role
                </TableCell>
                <TableCell>
                  <Badge className={getRoleBadgeColor(accountInfo.role)}>
                    {accountInfo.role}
                  </Badge>
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="font-medium flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  Account Created
                </TableCell>
                <TableCell>{formatDate(accountInfo.createdAt)}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell className="font-medium flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  Last Updated
                </TableCell>
                <TableCell>{formatDate(accountInfo.updatedAt)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Permissions */}
      <Card className={dashboardFormCardClass}>
        <CardHeader className={dashboardFormCardHeaderClass}>
          <CardTitle className={dashboardFormCardTitleClass}>Permissions</CardTitle>
          <CardDescription className={dashboardFormCardDescriptionClass}>
            Your assigned permissions and access levels
          </CardDescription>
        </CardHeader>
        <CardContent className={dashboardFormCardContentClass}>
          {Object.keys(groupedPermissions).length > 0 ? (
            <div className="space-y-3">
              {Object.entries(groupedPermissions).map(([category, perms]) => (
                <div key={category}>
                  <h4 className="mb-1.5 text-xs font-medium text-muted-foreground sm:text-sm">
                    {category} Permissions
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {perms.map((perm) => (
                      <Badge
                        key={perm}
                        variant="outline"
                        className="text-xs"
                      >
                        {perm.toString().replace(/_/g, " ")}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground sm:text-sm">No permissions assigned</p>
          )}
        </CardContent>
      </Card>

      {/* Quick Links */}
      {canManageUsers && (
        <Card className={dashboardFormCardClass}>
          <CardHeader className={dashboardFormCardHeaderClass}>
            <CardTitle className={dashboardFormCardTitleClass}>Quick Links</CardTitle>
            <CardDescription className={dashboardFormCardDescriptionClass}>
              Administrative tools and resources
            </CardDescription>
          </CardHeader>
          <CardContent className={dashboardFormCardContentClass}>
            <Link href="/users">
              <Button variant="outline" size="sm" className="w-full justify-start">
                <LinkIcon className="mr-2 h-4 w-4" />
                User Management
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

