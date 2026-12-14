import { prismaGlobal } from "~/sharedDb";

export async function catalogCodeExists(catalogCode: string): Promise<boolean> {
  return !!(await prismaGlobal.course.findFirst({
    where: { OR: [{ catalogCode }, { aliases: { some: { catalogCode } } }] },
  }));
}

export async function catalogCodeExistsMultiple(catalogCodes: string[]): Promise<boolean> {
  return !!(await prismaGlobal.course.findFirst({
    where: {
      OR: [
        { catalogCode: { in: catalogCodes } },
        { aliases: { some: { catalogCode: { in: catalogCodes } } } },
      ],
    },
  }));
}
