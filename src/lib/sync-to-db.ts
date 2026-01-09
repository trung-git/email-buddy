import type {
  // SyncUpdatedResponse,
  EmailMessage,
  EmailAddress,
  EmailAttachment,
  // EmailHeader,
} from "./types";
// import pLimit from "p-limit";
import { Prisma } from "@prisma/client";
import { db } from "~/server/db";
// import { OramaManager } from "./orama";
// import { getEmbeddings } from "./embeddings";
// import { turndown } from "./turndown";

async function syncEmailsToDatabase(emails: EmailMessage[], accountId: string) {
  console.log(`Syncing ${emails.length} emails to database`);
  // const limit = pLimit(10); // Process up to 10 emails concurrently

  // const oramaClient = new OramaManager(accountId);
  // oramaClient.initialize();

  try {
    // async function syncToOrama() {
    //   await Promise.all(
    //     emails.map((email) => {
    //       return limit(async () => {
    //         const body = turndown.turndown(
    //           email.body ?? email.bodySnippet ?? "",
    //         );
    //         const payload = `From: ${email.from.name} <${email.from.address}>\nTo: ${email.to.map((t) => `${t.name} <${t.address}>`).join(", ")}\nSubject: ${email.subject}\nBody: ${body}\n SentAt: ${new Date(email.sentAt).toLocaleString()}`;
    //         const bodyEmbedding = await getEmbeddings(payload);
    //         await oramaClient.insert({
    //           title: email.subject,
    //           body: body,
    //           rawBody: email.bodySnippet ?? "",
    //           from: `${email.from.name} <${email.from.address}>`,
    //           to: email.to.map((t) => `${t.name} <${t.address}>`),
    //           sentAt: new Date(email.sentAt).toLocaleString(),
    //           embeddings: bodyEmbedding,
    //           threadId: email.threadId,
    //         });
    //       });
    //     }),
    //   );
    // }

    async function syncToDB() {
      for (const [index, email] of emails.entries()) {
        await upsertEmail(email, index, accountId);
      }
    }

    // await Promise.all([syncToOrama(), syncToDB()]);
    await Promise.all([syncToDB()]);

    // await oramaClient.saveIndex();
  } catch (error) {
    console.log("error", error);
  }
}

async function upsertEmail(
  email: EmailMessage,
  index: number,
  accountId: string,
) {
  console.log(`Upserting email ${index + 1}`, JSON.stringify(email, null, 2));
  try {
    // determine email label type
    let emailLabelType: "inbox" | "sent" | "draft" = "inbox";
    if (
      email.sysLabels.includes("inbox") ||
      email.sysLabels.includes("important")
    ) {
      emailLabelType = "inbox";
    } else if (email.sysLabels.includes("sent")) {
      emailLabelType = "sent";
    } else if (email.sysLabels.includes("draft")) {
      emailLabelType = "draft";
    }

    // 1. Upsert EmailAddress records
    const emailAddressesNeedToSync = [
      email.from,
      ...email.to,
      ...email.cc,
      ...email.bcc,
      ...email.replyTo,
    ];

    const upsertEmailAddressPromises = [];
    for (const emailAddress of emailAddressesNeedToSync) {
      upsertEmailAddressPromises.push(
        upsertEmailAddress(emailAddress, accountId),
      );
    }

    const upsertEmailAddressResults = await Promise.all(
      upsertEmailAddressPromises,
    );

    const upsertedEmailAddresses = new Map(
      upsertEmailAddressResults
        .filter((address) => address !== null)
        .map((address) => [address.address, address]),
    );

    const fromAddress = upsertedEmailAddresses.get(email.from.address);

    if (!fromAddress) {
      console.log(
        `Failed to upsert from address for email ${email.bodySnippet}`,
      );
      return;
    }
    const toAddresses = email.to
      .map((address) => upsertedEmailAddresses.get(address.address))
      .filter((address) => !!address);
    const ccAddresses = email.cc
      .map((address) => upsertedEmailAddresses.get(address.address))
      .filter((address) => !!address);
    const bccAddresses = email.bcc
      .map((address) => upsertedEmailAddresses.get(address.address))
      .filter((address) => !!address);
    const replyToAddresses = email.replyTo
      .map((address) => upsertedEmailAddresses.get(address.address))
      .filter((address) => !!address);

    // 2. Upsert Thread

    const thread = await upsertThread(email, accountId, emailLabelType, [
      fromAddress.id,
      ...toAddresses.map((addr) => addr!.id),
      ...ccAddresses.map((addr) => addr!.id),
      ...bccAddresses.map((addr) => addr!.id),
      ...replyToAddresses.map((addr) => addr!.id),
    ]);

    if (!thread) {
      console.log(`Failed to upsert thread for email ${email.id}`);
      return;
    }
    // 3. Upsert Email
    // const email = await upsertEmail();
    await db.email.upsert({
      where: { id: email.id },
      update: {
        threadId: thread.id,
        createdTime: new Date(email.createdTime),
        lastModifiedTime: new Date(),
        sentAt: new Date(email.sentAt),
        receivedAt: new Date(email.receivedAt),
        internetMessageId: email.internetMessageId,
        subject: email.subject,
        sysLabels: email.sysLabels,
        keywords: email.keywords,
        sysClassifications: email.sysClassifications,
        sensitivity: email.sensitivity,
        meetingMessageMethod: email.meetingMessageMethod,
        fromId: fromAddress.id,
        to: { set: toAddresses.map((a) => ({ id: a!.id })) },
        cc: { set: ccAddresses.map((a) => ({ id: a!.id })) },
        bcc: { set: bccAddresses.map((a) => ({ id: a!.id })) },
        replyTo: { set: replyToAddresses.map((a) => ({ id: a!.id })) },
        hasAttachments: email.hasAttachments,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        internetHeaders: email.internetHeaders as any,
        body: email.body,
        bodySnippet: email.bodySnippet,
        inReplyTo: email.inReplyTo,
        references: email.references,
        threadIndex: email.threadIndex,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        nativeProperties: email.nativeProperties as any,
        folderId: email.folderId,
        omitted: email.omitted,
        emailLabel: emailLabelType,
      },
      create: {
        id: email.id,
        emailLabel: emailLabelType,
        threadId: thread.id,
        createdTime: new Date(email.createdTime),
        lastModifiedTime: new Date(),
        sentAt: new Date(email.sentAt),
        receivedAt: new Date(email.receivedAt),
        internetMessageId: email.internetMessageId,
        subject: email.subject,
        sysLabels: email.sysLabels,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        internetHeaders: email.internetHeaders as any,
        keywords: email.keywords,
        sysClassifications: email.sysClassifications,
        sensitivity: email.sensitivity,
        meetingMessageMethod: email.meetingMessageMethod,
        fromId: fromAddress.id,
        to: { connect: toAddresses.map((a) => ({ id: a!.id })) },
        cc: { connect: ccAddresses.map((a) => ({ id: a!.id })) },
        bcc: { connect: bccAddresses.map((a) => ({ id: a!.id })) },
        replyTo: { connect: replyToAddresses.map((a) => ({ id: a!.id })) },
        hasAttachments: email.hasAttachments,
        body: email.body,
        bodySnippet: email.bodySnippet,
        inReplyTo: email.inReplyTo,
        references: email.references,
        threadIndex: email.threadIndex,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        nativeProperties: email.nativeProperties as any,
        folderId: email.folderId,
        omitted: email.omitted,
      },
    });

    // 4. Upsert Attachments
    for (const attachment of email.attachments) {
      await upsertAttachment(email.id, attachment);
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      console.log(`Prisma error for email ${email.id}: ${error.message}`);
    } else {
      console.log(`Unknown error for email ${email.id}: ${error}`);
    }
  }
}

async function upsertEmailAddress(address: EmailAddress, accountId: string) {
  try {
    const result = await db.emailAddress.upsert({
      where: {
        accountId_address: {
          accountId,
          address: address.address,
        },
      },
      update: {
        raw: address.raw,
      },
      create: {
        name: address.name,
        address: address.address,
        raw: address.raw,
        accountId,
      },
    });
    return result;
  } catch (error) {
    console.log(`Failed to upsert email address: ${error}`);
    return null;
  }
}
async function upsertAttachment(emailId: string, attachment: EmailAttachment) {
  try {
    await db.emailAttachment.upsert({
      where: { id: attachment.id ?? "" },
      update: {
        name: attachment.name,
        mimeType: attachment.mimeType,
        size: attachment.size,
        inline: attachment.inline,
        contentId: attachment.contentId,
        content: attachment.content,
        contentLocation: attachment.contentLocation,
      },
      create: {
        id: attachment.id,
        emailId,
        name: attachment.name,
        mimeType: attachment.mimeType,
        size: attachment.size,
        inline: attachment.inline,
        contentId: attachment.contentId,
        content: attachment.content,
        contentLocation: attachment.contentLocation,
      },
    });
  } catch (error) {
    console.log(`Failed to upsert attachment for email ${emailId}: ${error}`);
  }
}

async function upsertThread(
  email: EmailMessage,
  accountId: string,
  emailLabelType: string,
  participantIds: string[],
) {
  try {
    const thread = await db.thread.upsert({
      where: { id: email.threadId },
      update: {
        subject: email.subject,
        lastMessageDate: new Date(email.sentAt),
        participantIds,
      },
      create: {
        id: email.threadId,
        accountId,
        subject: email.subject,
        done: false,
        draftStatus: emailLabelType === "draft",
        inboxStatus: emailLabelType === "inbox",
        sentStatus: emailLabelType === "sent",
        lastMessageDate: new Date(email.sentAt),
        participantIds,
      },
    });
    return thread;
  } catch (error) {
    console.log(`Failed to upsert thread ${email.threadId}: ${error}`);
    return null;
  }
}

export { syncEmailsToDatabase };
