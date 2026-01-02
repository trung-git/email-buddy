import { auth } from "@clerk/nextjs/server";
// import axios from "axios";
import { NextResponse, type NextRequest } from "next/server";
import { exchangeCodeForToken, getAccountInfo } from "~/lib/aurinko";
import { db } from "~/server/db";

export const GET = async (req: NextRequest) => {
  const { userId } = await auth();
  if (!userId) {
    return new Response("User not authenticated", { status: 401 });
  }
  const queryParams = req.nextUrl.searchParams;
  console.log("Aurinko callback received:", queryParams);

  if (queryParams.get("status") !== "success") {
    return new Response("Failed to link account", { status: 400 });
  }

  const code = queryParams.get("code");
  if (!code) {
    return new Response("Missing authorization code", { status: 400 });
  }

  const exchangeCodeForTokenResult = await exchangeCodeForToken(code);

  if (!exchangeCodeForTokenResult?.accessToken) {
    return new Response("Failed to exchange code for token", { status: 500 });
  }
  const accountDetails = await getAccountInfo(
    exchangeCodeForTokenResult.accessToken,
  );
  console.log("Account details:", accountDetails);

  await db.account.upsert({
    where: { id: exchangeCodeForTokenResult.accountId.toString() },
    update: {
      accessToken: exchangeCodeForTokenResult.accessToken,
    },
    create: {
      id: exchangeCodeForTokenResult.accountId.toString(),
      userId,
      emailAddress: accountDetails?.email,
      name: accountDetails.name,
      accessToken: exchangeCodeForTokenResult.accessToken,
    },
  });

  // axios
  //   .post("http://localhost:3000/api/initial-sync", {
  //     accountId: exchangeCodeForTokenResult.accountId.toString(),
  //     userId,
  //   })
  //   .then(() => {
  //     console.log("Initial sync triggered successfully");
  //   });

  // await axios.post(`${process.env.NEXT_PUBLIC_URL}/api/initial-sync`, {
  //   accountId: exchangeCodeForTokenResult.accountId.toString(),
  //   userId,
  // });

  return NextResponse.redirect(new URL("/mail", req.url));
};
