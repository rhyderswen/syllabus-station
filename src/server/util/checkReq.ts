import { prismaGlobal } from "~/sharedDb";

export async function getReqUser(req: any) {
  try {
    return await prismaGlobal.user.findUnique({
      where: {
        id: (req.user as any).netId,
      },
    });
  } catch {
    return null;
  }
}

export async function reqIsAdmin(req: any) {
  let user = await getReqUser(req);
  return user?.isAdmin ?? false;
}

export async function reqIsBanned(req: any) {
  let user = await getReqUser(req);
  return user?.isBanned ?? false;
}
