import { reqIsAdmin } from "#/util/checkReq";
import express from "express";

import { prismaGlobal } from "~/sharedDb";

const router = express.Router();

router.patch("/ban", async (req, res) => {
  if (!req.user) return res.status(401).send("Unauthorized.");
  if (!(await reqIsAdmin(req))) return res.status(401).send("Unauthorized.");

  try {
    await prismaGlobal.user.update({
      where: {
        id: req.query.bannedUser as string,
      },

      data: {
        isBanned: true,
      },
    });

    res.send("User successfully banned.");
  } catch (error) {
    console.error(error);
    res.status(500).send("Server Error.");
  }
});

export default router;
