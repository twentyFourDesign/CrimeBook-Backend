import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/src/lib/auth/guard";
import { fail, ok } from "@/src/lib/http/response";
import { prisma } from "@/src/lib/prisma";

const MAX_CONTACTS = 10;

const postSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().min(1).max(120).optional(),
});

type ContactRow = {
  id: string;
  contactUserId: string | null;
  name: string;
  email: string;
  phone: string | null;
  createdAt: Date;
};

function toItem(c: ContactRow) {
  return {
    id: c.id,
    contactUserId: c.contactUserId,
    name: c.name,
    email: c.email,
    phone: c.phone,
    onApp: Boolean(c.contactUserId),
    createdAt: c.createdAt.toISOString(),
  };
}

export async function GET(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const contacts = await prisma.sosTrustedContact.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
  });

  return ok("Trusted contacts", { contacts: contacts.map(toItem) });
}

/** Add a trusted contact by email. If the email belongs to a CrimeBook user they also get push alerts. */
export async function POST(request: NextRequest) {
  const { error, user } = await requireUser(request);
  if (error || !user) return fail(error ?? "Unauthorized", 401);

  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Enter a valid email address", 400, parsed.error.flatten());

  const { email } = parsed.data;
  if (email === user.email.toLowerCase()) {
    return fail("You cannot add yourself as a trusted contact", 400);
  }

  const count = await prisma.sosTrustedContact.count({ where: { userId: user.id } });
  if (count >= MAX_CONTACTS) {
    return fail(`You can add up to ${MAX_CONTACTS} trusted contacts`, 400);
  }

  const appUser = await prisma.user.findFirst({
    where: { email, deletedAt: null },
    select: { id: true, name: true, phone: true },
  });

  try {
    const contact = await prisma.sosTrustedContact.create({
      data: {
        userId: user.id,
        email,
        name: parsed.data.name ?? appUser?.name ?? email.split("@")[0],
        contactUserId: appUser?.id ?? null,
        phone: null,
      },
    });
    return ok("Trusted contact added", { contact: toItem(contact) }, 201);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("This contact is already on your list", 409);
    }
    throw e;
  }
}
