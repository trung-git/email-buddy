"use server";

import { auth } from "@clerk/nextjs/server";
import axios from "axios";

export const getAurinkoAuthUrl = async (
  serviceType: "Google" | "Office365",
) => {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("User not authenticated");
  }

  const clientId = process.env.AURINKO_CLIENT_ID;
  // const clientSecret = process.env.AURINKO_CLIENT_SECRET;
  // const signingSecret = process.env.AURINKO_SIGNING_SECRET;

  if (
    !clientId
    // || !clientSecret || !signingSecret
  ) {
    throw new Error("Missing AURINKO environment variables");
  }

  const params = new URLSearchParams({
    clientId: clientId,
    returnUrl: `${process.env.NEXT_PUBLIC_URL}/api/aurinko/callback`,
    responseType: "code",
    serviceType: serviceType,
    scopes: "Mail.ReadWrite Mail.Send Mail.Drafts",
    recycle: "true",
  });

  return `${process.env.AURINKO_AUTHORIZATION_URL}?${params.toString()}`;
};

export const exchangeCodeForToken = async (
  code: string,
): Promise<{
  accountId: number;
  accessToken: string;
  userId: string;
  userSession: string;
}> => {
  try {
    const res = await axios.post(
      `${process.env.AURINKO_TOKEN_EXCHANGE_URL}/${code}`,
      {},
      {
        auth: {
          username: process.env.AURINKO_CLIENT_ID as string,
          password: process.env.AURINKO_CLIENT_SECRET as string,
        },
      },
    );

    console.log("Token exchange response:", res.data);
    return res.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      console.error("Error exchanging code for token:", error.response.data);
    } else {
      console.error("Error exchanging code for token:", error);
    }
    throw error;
  }
};

export const getAccountInfo = async (
  accessToken: string,
): Promise<{ email: string; name: string; serviceProvider: string }> => {
  try {
    const res = await axios.get(`${process.env.AURINKO_ACCOUNT_DETAILS_URL}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    console.log("Account Details response:", res.data);
    return res.data;
  } catch (error) {
    console.error("Error fetching account info:", error);
    throw error;
  }
};

export const initEmailSync = async (
  accessToken: string,
): Promise<{
  ready: boolean;
  syncDeletedToken: string;
  syncUpdatedToken: string;
}> => {
  try {
    const res = await axios.post(
      `${process.env.AURINKO_INIT_EMAIL_SYNC}`,
      {
        daysWithin: 30,
      },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    );

    console.log("Email sync initiated:", res.data);
    return res.data;
  } catch (error) {
    console.error("Error initiating email sync:", error);
    throw error;
  }
};
