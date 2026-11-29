import { AccessLot } from '../domain/penaltyFree';

export type BreakdownViewModel = {
  title: string;
  amount: number;
  subtitle?: string;
  lots: AccessLot[];
};
