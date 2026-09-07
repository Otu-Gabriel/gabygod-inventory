import { roundMoney } from "@/lib/utils";

export interface InstallmentScheduleInput {
  remainingAmount: number;
  numberOfInstallments: number;
  frequency: string;
  startDate: Date;
}

export interface InstallmentSchedulePayment {
  installmentNumber: number;
  dueDate: Date;
  amount: number;
}

export function getInstallmentFrequencyDays(frequency: string): number {
  switch (frequency) {
    case "weekly":
      return 7;
    case "bi-weekly":
      return 14;
    case "monthly":
    default:
      return 30;
  }
}

export function buildInstallmentPaymentSchedule(
  input: InstallmentScheduleInput
): InstallmentSchedulePayment[] {
  const { remainingAmount, numberOfInstallments, frequency, startDate } = input;

  if (numberOfInstallments <= 0) return [];

  const baseInstallment = roundMoney(remainingAmount / numberOfInstallments);
  const daysToAdd = getInstallmentFrequencyDays(frequency);
  const payments: InstallmentSchedulePayment[] = [];

  for (let i = 0; i < numberOfInstallments; i++) {
    const dueDate = new Date(startDate);
    dueDate.setDate(dueDate.getDate() + i * daysToAdd);

    const amount =
      i === numberOfInstallments - 1
        ? roundMoney(remainingAmount - baseInstallment * (numberOfInstallments - 1))
        : baseInstallment;

    payments.push({
      installmentNumber: i + 1,
      dueDate,
      amount,
    });
  }

  return payments;
}
