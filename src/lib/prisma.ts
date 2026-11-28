import { PrismaClient } from '@prisma/client';
import { encrypt, decrypt } from './crypto';

type JsonRecord = Record<string, unknown>;

const ENCRYPTED_FIELDS: Record<string, string[]> = {
  rekammedis: [
    'keluhan',
    'anamnesisKeluhanUtama',
    'anamnesisRps',
    'anamnesisRpd',
    'anamnesisRiwayatObat',
    'anamnesisRiwayatKeluarga',
    'anamnesisKebiasaan',
    'pemeriksaanFisik',
  ],
  diagnosis: ['diagnosis'],
  resep: ['dosis', 'aturan', 'jumlah'],
};

const RELATION_TO_MODEL: Record<string, string> = {
  rekamMedis: 'rekammedis',
  diagnosis: 'diagnosis',
  resep: 'resep',
};

function isPlainObject(value: unknown): value is JsonRecord {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function encryptUpdateTarget(item: unknown, modelKey: string): unknown {
  if (Array.isArray(item)) {
    return item.map((entry) => encryptUpdateTarget(entry, modelKey));
  }
  if (!isPlainObject(item)) return item;

  if ('data' in item && isPlainObject(item.data)) {
    return { ...item, data: encryptModelData(item.data, modelKey) };
  }
  return encryptModelData(item, modelKey);
}

function encryptNestedWrite(value: unknown, targetModel: string): unknown {
  if (!isPlainObject(value)) return value;

  const output: JsonRecord = { ...value };

  if (output.create !== undefined) {
    output.create = encryptModelData(output.create, targetModel);
  }
  if (isPlainObject(output.createMany) && output.createMany.data !== undefined) {
    output.createMany = {
      ...output.createMany,
      data: encryptModelData(output.createMany.data, targetModel),
    };
  }
  if (output.update !== undefined) {
    output.update = encryptUpdateTarget(output.update, targetModel);
  }
  if (output.updateMany !== undefined) {
    output.updateMany = encryptUpdateTarget(output.updateMany, targetModel);
  }
  if (output.upsert !== undefined) {
    const mapUpsert = (entry: unknown) => {
      if (!isPlainObject(entry)) return entry;
      return {
        ...entry,
        ...(entry.create !== undefined
          ? { create: encryptModelData(entry.create, targetModel) }
          : {}),
        ...(entry.update !== undefined
          ? { update: encryptModelData(entry.update, targetModel) }
          : {}),
      };
    };
    output.upsert = Array.isArray(output.upsert)
      ? output.upsert.map(mapUpsert)
      : mapUpsert(output.upsert);
  }
  if (output.connectOrCreate !== undefined) {
    const mapConnect = (entry: unknown) => {
      if (!isPlainObject(entry)) return entry;
      return {
        ...entry,
        ...(entry.create !== undefined
          ? { create: encryptModelData(entry.create, targetModel) }
          : {}),
      };
    };
    output.connectOrCreate = Array.isArray(output.connectOrCreate)
      ? output.connectOrCreate.map(mapConnect)
      : mapConnect(output.connectOrCreate);
  }

  return output;
}

function encryptModelData(value: unknown, modelKey: string): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => encryptModelData(item, modelKey));
  }
  if (!isPlainObject(value)) return value;

  const fields = ENCRYPTED_FIELDS[modelKey] ?? [];
  const output: JsonRecord = { ...value };

  for (const [key, val] of Object.entries(output)) {
    if (fields.includes(key)) {
      if (typeof val === 'string') {
        output[key] = encrypt(val);
        continue;
      }
      if (isPlainObject(val) && typeof val.set === 'string') {
        output[key] = { ...val, set: encrypt(val.set) };
        continue;
      }
    }

    const childModel = RELATION_TO_MODEL[key];
    if (childModel && isPlainObject(val)) {
      output[key] = encryptNestedWrite(val, childModel);
    }
  }

  return output;
}

function decryptData<T>(value: T, modelKey: string): T {
  if (Array.isArray(value)) {
    return value.map((item) => decryptData(item, modelKey)) as unknown as T;
  }
  if (!isPlainObject(value)) return value;

  const fields = ENCRYPTED_FIELDS[modelKey] ?? [];
  const output: JsonRecord = { ...value };

  for (const [key, val] of Object.entries(output)) {
    if (typeof val === 'string' && fields.includes(key)) {
      output[key] = decrypt(val);
    } else if (Array.isArray(val) || isPlainObject(val)) {
      const childModel = RELATION_TO_MODEL[key] ?? '';
      output[key] = decryptData(val, childModel);
    }
  }

  return output as T;
}

const createPrismaClient = () => {
  const baseClient = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query'] : [],
  });

  return baseClient.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const modelKey = (model ?? '').toLowerCase();
          const rawArgs: unknown = args;
          let nextArgs: unknown = args;

          if (isPlainObject(rawArgs)) {
            const mutableArgs: JsonRecord = { ...rawArgs };

            if (
              operation === 'create' ||
              operation === 'createMany' ||
              operation === 'createManyAndReturn' ||
              operation === 'update' ||
              operation === 'updateMany'
            ) {
              if (mutableArgs.data !== undefined) {
                mutableArgs.data = encryptModelData(mutableArgs.data, modelKey);
              }
            } else if (operation === 'upsert') {
              if (mutableArgs.create !== undefined) {
                mutableArgs.create = encryptModelData(mutableArgs.create, modelKey);
              }
              if (mutableArgs.update !== undefined) {
                mutableArgs.update = encryptModelData(mutableArgs.update, modelKey);
              }
            }

            nextArgs = mutableArgs;
          }

          const result = await query(nextArgs as typeof args);
          return decryptData(result, modelKey);
        },
      },
    },
  });
};
type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as unknown as {
  prisma: ExtendedPrismaClient | undefined;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;