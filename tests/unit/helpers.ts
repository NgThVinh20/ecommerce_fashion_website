import { Prisma } from '@prisma/client';

export const D = (v: number | string) => new Prisma.Decimal(v);
export const nums = (xs: Prisma.Decimal[]) => xs.map((x) => x.toNumber());
