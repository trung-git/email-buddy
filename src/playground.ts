import { PrismaClient } from "generated/prisma";

const prisma = new PrismaClient();

await prisma.user.create({
  data: {
    emailAddress: "Testw",
    firstName: "Test",
    lastName: "Test",
  },
});

console.log("User created");
