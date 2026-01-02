import { NextResponse, type NextRequest } from "next/server";

export const GET = async (req: NextRequest) => {
  const searchParams = new URL(req.url).searchParams;
  console.log("Request received at /api/auth/callback", new URL(req.url));

  const redirectURL = new URL("https://api.aurinko.io/v1/auth/callback");
  redirectURL.searchParams.set("state", searchParams.get("state") || "");
  redirectURL.searchParams.set("code", searchParams.get("code") || "");
  redirectURL.searchParams.set("scope", searchParams.get("scope") || "");
  return NextResponse.redirect(redirectURL);
};
