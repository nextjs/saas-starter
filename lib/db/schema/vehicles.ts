import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  numeric,
  pgEnum,
  index,
  pgView,
} from 'drizzle-orm/pg-core';
import { eq, isNull, sql } from 'drizzle-orm';
import { people, peopleRoles } from './identity';

export const makes = pgTable('tb_makes', {
  id: serial('id').primaryKey(),
  description: text('description').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

export const vwTbMakesAll = pgView('vw_tb_makes_all').as((qb) =>
  qb.select({
    id: makes.id,
    description: makes.description,
    createdAt: makes.createdAt,
    deletedAt: makes.deletedAt,
  }).from(makes),
);

export const vwTbMakes = pgView('vw_tb_makes').as((qb) =>
  qb.select({
    id: makes.id,
    description: makes.description,
    createdAt: makes.createdAt,
    deletedAt: makes.deletedAt,
  })
    .from(makes)
    .where(isNull(makes.deletedAt)),
);

export const models = pgTable('tb_models', {
  id: serial('id').primaryKey(),
  description: text('description').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

export const vwTbModelsAll = pgView('vw_tb_models_all').as((qb) =>
  qb.select({
    id: models.id,
    description: models.description,
    createdAt: models.createdAt,
    deletedAt: models.deletedAt,
  }).from(models),
);

export const vwTbModels = pgView('vw_tb_models').as((qb) =>
  qb.select({
    id: models.id,
    description: models.description,
    createdAt: models.createdAt,
    deletedAt: models.deletedAt,
  })
    .from(models)
    .where(isNull(models.deletedAt)),
);

export const trims = pgTable('tb_trims', {
  id: serial('id').primaryKey(),
  description: text('description').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

export const vwTbTrimsAll = pgView('vw_tb_trims_all').as((qb) =>
  qb.select({
    id: trims.id,
    description: trims.description,
    createdAt: trims.createdAt,
    deletedAt: trims.deletedAt,
  }).from(trims),
);

export const vwTbTrims = pgView('vw_tb_trims').as((qb) =>
  qb.select({
    id: trims.id,
    description: trims.description,
    createdAt: trims.createdAt,
    deletedAt: trims.deletedAt,
  })
    .from(trims)
    .where(isNull(trims.deletedAt)),
);

export const conditions = pgTable('tb_conditions', {
  id: serial('id').primaryKey(),
  description: text('description').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

export const vwTbConditionsAll = pgView('vw_tb_conditions_all').as((qb) =>
  qb.select({
    id: conditions.id,
    description: conditions.description,
    createdAt: conditions.createdAt,
    deletedAt: conditions.deletedAt,
  }).from(conditions),
);

export const vwTbConditions = pgView('vw_tb_conditions').as((qb) =>
  qb.select({
    id: conditions.id,
    description: conditions.description,
    createdAt: conditions.createdAt,
    deletedAt: conditions.deletedAt,
  })
    .from(conditions)
    .where(isNull(conditions.deletedAt)),
);

export const vehicleOwnership = pgEnum('vehicle_ownership', ['paid-off', 'loan', 'lease']);

export const vehicleTitle = pgEnum('vehicle_title', ['clean', 'salvage', 'non-repairable', 'no title']);

export const vehicles = pgTable('tb_vehicles', {
  id: serial('id').primaryKey(),
  vim: text('vim').notNull(),
  year: integer('year').notNull(),
  make: integer('make').notNull().references(() => makes.id),
  model: integer('model').notNull().references(() => models.id),
  trims: integer('trims').references(() => trims.id),
  mileage: integer('mileage'),
  fuelTypePrimary: text('fuel_type_primary'),
  type: text('type'),
  note: text('note'),
  ownership: vehicleOwnership('ownership'),
  title: vehicleTitle('title'),
  plate: text('plate'),
  peopleRolesId: integer('people_roles_id').notNull().references(() => peopleRoles.id),
  latitude: numeric('latitude', { precision: 9, scale: 6 }),
  longitude: numeric('longitude', { precision: 9, scale: 6 }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at'),
  deletedAt: timestamp('deleted_at'),
}, (table) => [
  index('tb_vehicles_vim_idx').on(table.vim),
]);

export const vwTbVehiclesAll = pgView('vw_tb_vehicles_all').as((qb) =>
  qb.select({
    id: vehicles.id,
    vim: vehicles.vim,
    year: vehicles.year,
    make: vehicles.make,
    model: vehicles.model,
    trims: vehicles.trims,
    mileage: vehicles.mileage,
    fuelTypePrimary: vehicles.fuelTypePrimary,
    type: vehicles.type,
    note: vehicles.note,
    ownership: vehicles.ownership,
    title: vehicles.title,
    plate: vehicles.plate,
    peopleRolesId: vehicles.peopleRolesId,
    latitude: vehicles.latitude,
    longitude: vehicles.longitude,
    createdAt: vehicles.createdAt,
    updatedAt: vehicles.updatedAt,
    deletedAt: vehicles.deletedAt,
  })
    .from(vehicles)
    .innerJoin(peopleRoles, eq(vehicles.peopleRolesId, peopleRoles.id))
    .innerJoin(people, eq(peopleRoles.peopleId, people.id)),
);

export const vwTbVehicles = pgView('vw_tb_vehicles').as((qb) =>
  qb.select({
    id: vehicles.id,
    vim: vehicles.vim,
    year: vehicles.year,
    make: vehicles.make,
    model: vehicles.model,
    trims: vehicles.trims,
    mileage: vehicles.mileage,
    fuelTypePrimary: vehicles.fuelTypePrimary,
    type: vehicles.type,
    note: vehicles.note,
    ownership: vehicles.ownership,
    title: vehicles.title,
    plate: vehicles.plate,
    peopleRolesId: vehicles.peopleRolesId,
    latitude: vehicles.latitude,
    longitude: vehicles.longitude,
    createdAt: vehicles.createdAt,
    updatedAt: vehicles.updatedAt,
    deletedAt: vehicles.deletedAt,
  })
    .from(vehicles)
    .innerJoin(peopleRoles, eq(vehicles.peopleRolesId, peopleRoles.id))
    .innerJoin(people, eq(peopleRoles.peopleId, people.id))
    .where(isNull(vehicles.deletedAt)),
);

export const vehicleConditions = pgTable('tb_vehicle_conditions', {
  vehicleId: integer('vehicle_id')
    .notNull()
    .references(() => vehicles.id),
  conditionsId: integer('conditions_id')
    .notNull()
    .references(() => conditions.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

export const vwTbVehicleConditionsAll = pgView('vw_tb_vehicle_conditions_all').as((qb) =>
  qb.select({
    id: vehicles.id,
    vim: vehicles.vim,
    year: vehicles.year,
    make: vehicles.make,
    model: vehicles.model,
    trims: vehicles.trims,
    mileage: vehicles.mileage,
    fuelTypePrimary: vehicles.fuelTypePrimary,
    type: vehicles.type,
    note: vehicles.note,
    ownership: vehicles.ownership,
    title: vehicles.title,
    plate: vehicles.plate,
    peopleRolesId: vehicles.peopleRolesId,
    latitude: vehicles.latitude,
    longitude: vehicles.longitude,
    createdAt: vehicles.createdAt,
    updatedAt: vehicles.updatedAt,
    deletedAt: vehicles.deletedAt,
    conditionId: sql<number>`${conditions.id}`.as('condition_id'),
    conditionDescription: sql<string>`${conditions.description}`.as('condition_description'),
    conditionCreatedAt: sql<Date | null>`${vehicleConditions.createdAt}`.as('condition_created_at'),
    conditionDeletedAt: sql<Date | null>`${vehicleConditions.deletedAt}`.as('condition_deleted_at'),
    conditionEntityCreatedAt: sql<Date>`${conditions.createdAt}`.as('condition_entity_created_at'),
    conditionEntityDeletedAt: sql<Date | null>`${conditions.deletedAt}`.as('condition_entity_deleted_at'),
  })
    .from(vehicles)
    .leftJoin(vehicleConditions, eq(vehicleConditions.vehicleId, vehicles.id))
    .innerJoin(conditions, eq(conditions.id, vehicleConditions.conditionsId)),
);

export const vwTbVehicleConditions = pgView('vw_tb_vehicle_conditions').as((qb) =>
  qb.select({
    id: vehicles.id,
    vim: vehicles.vim,
    year: vehicles.year,
    make: vehicles.make,
    model: vehicles.model,
    trims: vehicles.trims,
    mileage: vehicles.mileage,
    fuelTypePrimary: vehicles.fuelTypePrimary,
    type: vehicles.type,
    note: vehicles.note,
    ownership: vehicles.ownership,
    title: vehicles.title,
    plate: vehicles.plate,
    peopleRolesId: vehicles.peopleRolesId,
    latitude: vehicles.latitude,
    longitude: vehicles.longitude,
    createdAt: vehicles.createdAt,
    updatedAt: vehicles.updatedAt,
    deletedAt: vehicles.deletedAt,
    conditionId: sql<number>`${conditions.id}`.as('condition_id'),
    conditionDescription: sql<string>`${conditions.description}`.as('condition_description'),
    conditionCreatedAt: sql<Date | null>`${vehicleConditions.createdAt}`.as('condition_created_at'),
    conditionDeletedAt: sql<Date | null>`${vehicleConditions.deletedAt}`.as('condition_deleted_at'),
    conditionEntityCreatedAt: sql<Date>`${conditions.createdAt}`.as('condition_entity_created_at'),
    conditionEntityDeletedAt: sql<Date | null>`${conditions.deletedAt}`.as('condition_entity_deleted_at'),
  })
    .from(vehicles)
    .leftJoin(vehicleConditions, eq(vehicleConditions.vehicleId, vehicles.id))
    .innerJoin(conditions, eq(conditions.id, vehicleConditions.conditionsId))
    .where(isNull(vehicleConditions.deletedAt)),
);

export type Make = typeof makes.$inferSelect;

export type NewMake = typeof makes.$inferInsert;

export type Model = typeof models.$inferSelect;

export type NewModel = typeof models.$inferInsert;

export type Trim = typeof trims.$inferSelect;

export type NewTrim = typeof trims.$inferInsert;

export type Condition = typeof conditions.$inferSelect;

export type NewCondition = typeof conditions.$inferInsert;

export type Vehicle = typeof vehicles.$inferSelect;

export type NewVehicle = typeof vehicles.$inferInsert;

export type VehicleCondition = typeof vehicleConditions.$inferSelect;

export type NewVehicleCondition = typeof vehicleConditions.$inferInsert;
