import "server-only";

import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { MongoClient } from "mongodb";
import { z } from "zod";
import { getGoogleOAuthCredentials } from "@/lib/google-oauth";

const publicRole = z.enum(["donor", "charity", "volunteer"]);

const mongoUri = process.env.MONGODB_URI?.trim();
if (!mongoUri) throw new Error("MONGODB_URI is required to configure authentication.");

const googleCredentials = getGoogleOAuthCredentials();

declare global {
  var foodBridgeAuthMongoClient: MongoClient | undefined;
}

const client = (globalThis.foodBridgeAuthMongoClient ??= new MongoClient(mongoUri));

export const auth = betterAuth({
  database: mongodbAdapter(client.db(), { client }),
  emailAndPassword: { enabled: true },
  ...(googleCredentials && {
    socialProviders: {
      google: googleCredentials,
    },
  }),
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        input: true,
        validator: { input: publicRole },
      },
      phone: {
        type: "string",
        required: false,
        input: true,
      },
      area: {
        type: "string",
        required: false,
        input: true,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          if (user.role == null) return { data: { ...user, role: null } };
          if (!publicRole.safeParse(user.role).success) return false;
          return { data: { ...user, role: user.role } };
        },
      },
      update: {
        before: async (user) => {
          if (Object.hasOwn(user, "role")) return false;
          return true;
        },
      },
    },
  },
});
