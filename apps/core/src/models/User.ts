import {
  type InferSchemaType,
  Schema,
  type ValidatorProps,
  model,
} from 'mongoose';

const userSchema = new Schema(
  {
    ra: {
      type: Number,
      unique: true,
      partialFilterExpression: { ra: { $type: 'number' } },
    },
    email: {
      type: String,
      validate: {
        validator: (email: string) =>
          email ? email.includes('ufabc.edu.br') : true,
        message: (props: ValidatorProps) =>
          `${props.value} não é um e-mail válido.`,
      },
      unique: true,
      partialFilterExpression: { email: { $exists: true } },
    },
    confirmed: {
      type: Boolean,
      default: false,
    },
    expiresAt: {
      type: Date,
      default: null,
      index: { expireAfterSeconds: 0 },
    },
    active: {
      type: Boolean,
      default: true,
    },
    oauth: {
      facebook: String,
      emailFacebook: String,
      google: String,
      emailGoogle: String,
      email: String,
      picture: String,
    },
    devices: [
      {
        phone: {
          type: String,
          required: true,
        },
        token: {
          type: String,
          required: true,
        },
        deviceId: {
          type: String,
          required: true,
        },
      },
    ],
    permissions: { type: [String], default: [] },
  },
  {
    methods: {
      addDevice(device: (typeof this.devices)[number]) {
        this.devices.unshift(device);

        const uniqueDevices = [];
        const uniqueDeviceIds = new Set<string>();
        for (const device of this.devices) {
          if (!uniqueDeviceIds.has(device._id.toString())) {
            uniqueDevices.push(device);
            uniqueDeviceIds.add(device.deviceId);
          }
        }

        this.devices = uniqueDevices as typeof this.devices;
      },
      removeDevice(deviceId: string) {
        this.devices = this.devices.filter(
          (device) => device.deviceId !== deviceId
        ) as typeof this.devices;
      },
    },
    timestamps: true,
  }
);

const userRaHistorySchema = new Schema(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'users', required: true },
    ra: { type: Number, required: true },
    status: {
      type: String,
      enum: ['current', 'replaced'],
      default: 'current',
    },
  },
  { timestamps: true }
);

userRaHistorySchema.index({ user_id: 1, ra: 1 });
userRaHistorySchema.index({ user_id: 1, status: 1 });

export type UserRaHistory = InferSchemaType<typeof userRaHistorySchema>;
export type UserRaHistoryDocument = ReturnType<
  (typeof UserRaHistoryModel)['hydrate']
>;

export const UserRaHistoryModel = model<UserRaHistory>(
  'user_ra_history',
  userRaHistorySchema
);

type UserBase = InferSchemaType<typeof userSchema>;
export type User = Omit<UserBase, 'expiresAt'> & { expiresAt: Date | null };

export type UserDocument = ReturnType<(typeof UserModel)['hydrate']>;
export const UserModel = model<User>('users', userSchema);
