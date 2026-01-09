import axios from "axios";
import type {
  EmailMessage,
  StartSyncParams,
  SyncResponse,
  SyncUpdatedResponse,
} from "./types";
import { db } from "~/server/db";

class Account {
  constructor(private accessToken: string) {}

  private async startSync() {
    const params: StartSyncParams = {
      daysWithin: 2,
      bodyType: "html",
    };

    const response = await axios.post<SyncResponse>(
      process.env.AURINKO_INIT_EMAIL_SYNC!,
      {},
      {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
        params,
      },
    );
    return response.data;
  }

  async getUpdatedEmails(params: { deltaToken?: string; pageToken?: string }) {
    const response = await axios.get<SyncUpdatedResponse>(
      process.env.AURINKO_REQUEST_CHANGED_EMAILS!,
      {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
        params: params,
      },
    );

    return response.data;
  }
  async performInitialSync() {
    try {
      let syncResponse = await this.startSync();

      let syncRetryCount = 0;

      while (!syncResponse.ready && syncRetryCount < 5) {
        console.log("Sync is not ready");

        console.log(`Retry ${syncRetryCount + 1} time`);
        syncRetryCount++;

        await new Promise((resolve) => setTimeout(resolve, 10000)); // wait for 10 seconds

        syncResponse = await this.startSync();
      }

      if (!syncResponse.ready) {
        throw new Error("Initial sync not ready after retries");
      }

      // Sync setup is ready, proceed to get updated emails
      let storedDeltaToken = syncResponse.syncUpdatedToken;
      const emails: EmailMessage[] = [];

      let updatedEmails = await this.getUpdatedEmails({
        deltaToken: storedDeltaToken,
      });

      while (updatedEmails.length !== 0) {
        emails.push(...updatedEmails.records);
        console.log(
          `Fetched ${updatedEmails.records.length} emails, total so far: ${emails.length}`,
        );

        if (updatedEmails.nextDeltaToken) {
          storedDeltaToken = updatedEmails.nextDeltaToken;
          updatedEmails = await this.getUpdatedEmails({
            deltaToken: updatedEmails.nextDeltaToken,
          });
        }
      }

      // Save the delta token to the database
      const updatedAccount = await db.account.update({
        where: { token: this.accessToken },
        data: {
          nextDeltaToken: storedDeltaToken,
        },
      });

      return {
        emails,
        deltaToken: storedDeltaToken,
        account: updatedAccount,
      };
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error("Axios error during initial sync:", error.response?.data);
      } else {
        console.error("Unexpected error during initial sync:", error);
      }
      throw error;
    }
  }
}

export default Account;
