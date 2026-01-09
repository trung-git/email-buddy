import { auth } from "@clerk/nextjs/server";
import { NextRequest } from "next/server";
import Account from "~/lib/account";
import { syncEmailsToDatabase } from "~/lib/sync-to-db";
import { db } from "~/server/db";

export const POST = async (req: NextRequest) => {
  const { userId } = await auth();
  const { accountId } = await req.json();

  if (!userId) {
    return new Response("User not authenticated", { status: 401 });
  }

  if (!accountId) {
    return new Response("Missing accountId", { status: 400 });
  }

  const accountDb = await db.account.findUnique({
    where: { id: accountId, userId },
  });

  if (!accountDb) {
    return new Response("Account not found", { status: 404 });
  }

  console.log("Account found, starting initial sync:", accountDb);

  // // do actual work here (call APIs, DB writes, etc.)

  const account = new Account(accountDb.token);
  const syncResponse = await account.performInitialSync();

  console.log(
    "Init sync email successfully!, with ",
    syncResponse.emails.length,
    " emails",
  );

  await syncEmailsToDatabase(syncResponse.emails, accountId);

  return new Response("completed", { status: 200 });
};
