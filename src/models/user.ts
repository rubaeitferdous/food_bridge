import { model, models, Model, Schema, Types } from "mongoose";

export const USER_ROLES = ["admin", "donor", "charity", "volunteer"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface UserRecord {
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  role: UserRole | null;
  phone?: string | null;
  area?: string | null;
  organizationId?: Types.ObjectId | null;
}

const userSchema = new Schema<UserRecord>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    image: { type: String, default: null },
    role: { type: String, enum: USER_ROLES, default: null },
    phone: { type: String, trim: true, maxlength: 32, default: null },
    area: { type: String, trim: true, maxlength: 120, default: null },
    organizationId: { type: Schema.Types.ObjectId, ref: "Organization", default: null },
  },
  { collection: "user", timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true, name: "user_email_uidx" });

export const UserModel =
  (models.User as Model<UserRecord> | undefined) ?? model<UserRecord>("User", userSchema);
