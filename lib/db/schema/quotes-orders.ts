import {
  pgTable,
  serial,
  text,
  timestamp,
  integer,
  numeric,
  pgEnum,
  pgView,
} from 'drizzle-orm/pg-core';
import { eq, isNull, sql } from 'drizzle-orm';
import { addresses, people, peopleRoles } from './identity';
import { makes, models, trims, vehicles } from './vehicles';

export const quoteOrigemType = pgEnum('quote_origem_type', ['online', 'app', 'phone']);

export const quoteStatus = pgEnum('quote_status', ['pending', 'processing', 'analysed']);

export const quotes = pgTable('tb_quotes', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity({ startWith: 10000 }),
  year: integer('year').notNull(),
  makeId: integer('make_id').notNull().references(() => makes.id),
  modelsId: integer('models_id').notNull().references(() => models.id),
  trimsId: integer('trims_id').references(() => trims.id),
  fullName: text('full_name').notNull(),
  zipCode: text('zip_code').notNull(),
  phone: text('phone').notNull(),
  description: text('description'),
  origemType: quoteOrigemType('origem_type'),
  status: quoteStatus('status'),
  value: numeric('value'),
  note: text('note'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

export const vwTbQuotesAll = pgView('vw_tb_quotes_all').as((qb) =>
  qb.select({
    id: quotes.id,
    year: quotes.year,
    makeId: quotes.makeId,
    makeDescription: sql<string>`${makes.description}`.as('make_description'),
    modelsId: quotes.modelsId,
    modelDescription: sql<string>`${models.description}`.as('model_description'),
    trimsId: quotes.trimsId,
    trimDescription: sql<string>`${trims.description}`.as('trim_description'),
    fullName: quotes.fullName,
    zipCode: quotes.zipCode,
    phone: quotes.phone,
    description: quotes.description,
    origemType: quotes.origemType,
    status: quotes.status,
    value: quotes.value,
    note: quotes.note,
    createdAt: quotes.createdAt,
    makeCreatedAt: makes.createdAt,
    makeDeletedAt: makes.deletedAt,
    modelCreatedAt: models.createdAt,
    modelDeletedAt: models.deletedAt,
    trimCreatedAt: trims.createdAt,
    trimDeletedAt: trims.deletedAt,
  })
    .from(quotes)
    .innerJoin(makes, eq(quotes.makeId, makes.id))
    .innerJoin(models, eq(quotes.modelsId, models.id))
    .leftJoin(trims, eq(quotes.trimsId, trims.id)),
);

export const vwTbQuotes = pgView('vw_tb_quotes').as((qb) =>
  qb.select({
    id: quotes.id,
    year: quotes.year,
    makeId: quotes.makeId,
    makeDescription: sql<string>`${makes.description}`.as('make_description'),
    modelsId: quotes.modelsId,
    modelDescription: sql<string>`${models.description}`.as('model_description'),
    trimsId: quotes.trimsId,
    trimDescription: sql<string>`${trims.description}`.as('trim_description'),
    fullName: quotes.fullName,
    zipCode: quotes.zipCode,
    phone: quotes.phone,
    description: quotes.description,
    origemType: quotes.origemType,
    status: quotes.status,
    value: quotes.value,
    note: quotes.note,
    createdAt: quotes.createdAt,
    makeCreatedAt: makes.createdAt,
    makeDeletedAt: makes.deletedAt,
    modelCreatedAt: models.createdAt,
    modelDeletedAt: models.deletedAt,
    trimCreatedAt: trims.createdAt,
    trimDeletedAt: trims.deletedAt,
  })
    .from(quotes)
    .innerJoin(makes, eq(quotes.makeId, makes.id))
    .innerJoin(models, eq(quotes.modelsId, models.id))
    .leftJoin(trims, eq(quotes.trimsId, trims.id))
    .where(isNull(quotes.deletedAt)),
);

export const orders = pgTable('tb_orders', {
  id: integer('id').primaryKey().generatedByDefaultAsIdentity({ startWith: 20000 }),
  peopleRolesId: integer('people_roles_id').notNull().references(() => peopleRoles.id),
  quotesId: integer('quotes_id').references(() => quotes.id),
  cost: numeric('cost').notNull(),
  dtTowing: timestamp('dt_towing'),
  dtOpen: timestamp('dt_open').notNull().defaultNow(),
  dtProcessing: timestamp('dt_processing'),
  dtClosed: timestamp('dt_closed'),
});

export const vwTbQuotesTbOrdersAll = pgView('vw_tb_quotes_tb_orders_all').as((qb) =>
  qb.select({
    id: quotes.id,
    year: quotes.year,
    makeId: quotes.makeId,
    modelsId: quotes.modelsId,
    trimsId: quotes.trimsId,
    fullName: quotes.fullName,
    zipCode: quotes.zipCode,
    phone: quotes.phone,
    description: quotes.description,
    origemType: quotes.origemType,
    status: quotes.status,
    value: quotes.value,
    note: quotes.note,
    createdAt: quotes.createdAt,
    orderId: sql<number | null>`${orders.id}`.as('order_id'),
    peopleId: sql<number>`${people.id}`.as('people_id'),
    peopleName: sql<string>`${people.name}`.as('people_name'),
    cost: orders.cost,
    dtTowing: orders.dtTowing,
    dtOpen: orders.dtOpen,
    dtProcessing: orders.dtProcessing,
    dtClosed: orders.dtClosed,
    peopleUrlPhoto: sql<string | null>`${people.urlPhoto}`.as('people_url_photo'),
    peopleSsn: sql<string | null>`${people.ssn}`.as('people_ssn'),
    peopleBirthDate: sql<string | null>`${people.birthDate}`.as('people_birth_date'),
  })
    .from(quotes)
    .leftJoin(orders, eq(orders.quotesId, quotes.id))
    .innerJoin(peopleRoles, eq(orders.peopleRolesId, peopleRoles.id))
    .innerJoin(people, eq(peopleRoles.peopleId, people.id)),
);

export const vwTbQuotesTbOrders = pgView('vw_tb_quotes_tb_orders').as((qb) =>
  qb.select({
    id: quotes.id,
    year: quotes.year,
    makeId: quotes.makeId,
    modelsId: quotes.modelsId,
    trimsId: quotes.trimsId,
    fullName: quotes.fullName,
    zipCode: quotes.zipCode,
    phone: quotes.phone,
    description: quotes.description,
    origemType: quotes.origemType,
    status: quotes.status,
    value: quotes.value,
    note: quotes.note,
    createdAt: quotes.createdAt,
    orderId: sql<number | null>`${orders.id}`.as('order_id'),
    peopleId: sql<number>`${people.id}`.as('people_id'),
    peopleName: sql<string>`${people.name}`.as('people_name'),
    cost: orders.cost,
    dtTowing: orders.dtTowing,
    dtOpen: orders.dtOpen,
    dtProcessing: orders.dtProcessing,
    dtClosed: orders.dtClosed,
    peopleUrlPhoto: sql<string | null>`${people.urlPhoto}`.as('people_url_photo'),
    peopleSsn: sql<string | null>`${people.ssn}`.as('people_ssn'),
    peopleBirthDate: sql<string | null>`${people.birthDate}`.as('people_birth_date'),
  })
    .from(quotes)
    .leftJoin(orders, eq(orders.quotesId, quotes.id))
    .innerJoin(peopleRoles, eq(orders.peopleRolesId, peopleRoles.id))
    .innerJoin(people, eq(peopleRoles.peopleId, people.id))
    .where(isNull(orders.dtClosed)),
);

export const vwTbPeopleTbOrdersAll = pgView('vw_tb_people_tb_orders_all').as((qb) =>
  qb.select({
    id: people.id,
    name: people.name,
    urlPhoto: people.urlPhoto,
    email: people.email,
    note: people.note,
    type: people.type,
    createdAt: people.createdAt,
    updatedAt: people.updatedAt,
    deletedAt: people.deletedAt,
    orderId: sql<number | null>`${orders.id}`.as('order_id'),
    quotesId: orders.quotesId,
    cost: orders.cost,
    dtTowing: orders.dtTowing,
    dtOpen: orders.dtOpen,
    dtProcessing: orders.dtProcessing,
    dtClosed: orders.dtClosed,
    ssn: people.ssn,
    birthDate: people.birthDate,
  })
    .from(people)
    .leftJoin(orders, sql`${orders.peopleRolesId} in (select ${peopleRoles.id} from ${peopleRoles} where ${peopleRoles.peopleId} = ${people.id})`),
);

export const vwTbPeopleTbOrders = pgView('vw_tb_people_tb_orders').as((qb) =>
  qb.select({
    id: people.id,
    name: people.name,
    urlPhoto: people.urlPhoto,
    email: people.email,
    note: people.note,
    type: people.type,
    createdAt: people.createdAt,
    updatedAt: people.updatedAt,
    deletedAt: people.deletedAt,
    orderId: sql<number | null>`${orders.id}`.as('order_id'),
    quotesId: orders.quotesId,
    cost: orders.cost,
    dtTowing: orders.dtTowing,
    dtOpen: orders.dtOpen,
    dtProcessing: orders.dtProcessing,
    dtClosed: orders.dtClosed,
    ssn: people.ssn,
    birthDate: people.birthDate,
  })
    .from(people)
    .leftJoin(orders, sql`${orders.peopleRolesId} in (select ${peopleRoles.id} from ${peopleRoles} where ${peopleRoles.peopleId} = ${people.id})`)
    .where(isNull(orders.dtClosed)),
);

export const ordersVehicles = pgTable('tb_orders_vehicles', {
  id: serial('id').primaryKey(),
  vehiclesId: integer('vehicles_id').notNull().references(() => vehicles.id),
  ordersId: integer('orders_id').notNull().references(() => orders.id),
  addressesId: integer('addresses_id').references(() => addresses.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

export const vwTbQuotesTbOrdersVehiclesAll = pgView('vw_tb_quotes_tb_orders_vehicles_all').as((qb) =>
  qb.select({
    id: quotes.id,
    year: quotes.year,
    makeId: quotes.makeId,
    modelsId: quotes.modelsId,
    trimsId: quotes.trimsId,
    fullName: quotes.fullName,
    zipCode: quotes.zipCode,
    phone: quotes.phone,
    description: quotes.description,
    origemType: quotes.origemType,
    status: quotes.status,
    value: quotes.value,
    note: quotes.note,
    createdAt: quotes.createdAt,
    orderId: sql<number | null>`${orders.id}`.as('order_id'),
    peopleId: peopleRoles.peopleId,
    cost: orders.cost,
    dtTowing: orders.dtTowing,
    dtOpen: orders.dtOpen,
    dtProcessing: orders.dtProcessing,
    dtClosed: orders.dtClosed,
    orderVehicleId: sql<number>`${ordersVehicles.id}`.as('order_vehicle_id'),
    addressId: ordersVehicles.addressesId,
    orderVehicleCreatedAt: sql<Date>`${ordersVehicles.createdAt}`.as('order_vehicle_created_at'),
    orderVehicleDeletedAt: sql<Date | null>`${ordersVehicles.deletedAt}`.as('order_vehicle_deleted_at'),
    vehicleId: sql<number>`${vehicles.id}`.as('vehicle_id'),
    vehicleVim: sql<string>`${vehicles.vim}`.as('vehicle_vim'),
    vehicleYear: sql<number>`${vehicles.year}`.as('vehicle_year'),
    vehicleMake: sql<number>`${vehicles.make}`.as('vehicle_make'),
    vehicleModel: sql<number>`${vehicles.model}`.as('vehicle_model'),
    vehicleTrims: sql<number | null>`${vehicles.trims}`.as('vehicle_trims'),
    vehicleMileage: sql<number | null>`${vehicles.mileage}`.as('vehicle_mileage'),
    vehicleFuelTypePrimary: sql<string | null>`${vehicles.fuelTypePrimary}`.as('vehicle_fuel_type_primary'),
    vehicleType: sql<string | null>`${vehicles.type}`.as('vehicle_type'),
    vehicleNote: sql<string | null>`${vehicles.note}`.as('vehicle_note'),
    vehicleOwnership: sql<typeof vehicles.$inferSelect.ownership>`${vehicles.ownership}`.as('vehicle_ownership'),
    vehicleTitle: sql<typeof vehicles.$inferSelect.title>`${vehicles.title}`.as('vehicle_title'),
    vehiclePlate: sql<string | null>`${vehicles.plate}`.as('vehicle_plate'),
    vehiclePeopleRolesId: sql<number>`${vehicles.peopleRolesId}`.as('vehicle_people_roles_id'),
    vehicleLatitude: sql<string | null>`${vehicles.latitude}`.as('vehicle_latitude'),
    vehicleLongitude: sql<string | null>`${vehicles.longitude}`.as('vehicle_longitude'),
    vehicleCreatedAt: sql<Date>`${vehicles.createdAt}`.as('vehicle_created_at'),
    vehicleUpdatedAt: sql<Date | null>`${vehicles.updatedAt}`.as('vehicle_updated_at'),
    vehicleDeletedAt: sql<Date | null>`${vehicles.deletedAt}`.as('vehicle_deleted_at'),
  })
    .from(quotes)
    .leftJoin(orders, eq(orders.quotesId, quotes.id))
    .leftJoin(peopleRoles, eq(orders.peopleRolesId, peopleRoles.id))
    .innerJoin(ordersVehicles, eq(ordersVehicles.ordersId, orders.id))
    .innerJoin(vehicles, eq(vehicles.id, ordersVehicles.vehiclesId)),
);

export const vwTbQuotesTbOrdersVehicles = pgView('vw_tb_quotes_tb_orders_vehicles').as((qb) =>
  qb.select({
    id: quotes.id,
    year: quotes.year,
    makeId: quotes.makeId,
    modelsId: quotes.modelsId,
    trimsId: quotes.trimsId,
    fullName: quotes.fullName,
    zipCode: quotes.zipCode,
    phone: quotes.phone,
    description: quotes.description,
    origemType: quotes.origemType,
    status: quotes.status,
    value: quotes.value,
    note: quotes.note,
    createdAt: quotes.createdAt,
    orderId: sql<number | null>`${orders.id}`.as('order_id'),
    peopleId: peopleRoles.peopleId,
    cost: orders.cost,
    dtTowing: orders.dtTowing,
    dtOpen: orders.dtOpen,
    dtProcessing: orders.dtProcessing,
    dtClosed: orders.dtClosed,
    orderVehicleId: sql<number>`${ordersVehicles.id}`.as('order_vehicle_id'),
    addressId: ordersVehicles.addressesId,
    orderVehicleCreatedAt: sql<Date>`${ordersVehicles.createdAt}`.as('order_vehicle_created_at'),
    orderVehicleDeletedAt: sql<Date | null>`${ordersVehicles.deletedAt}`.as('order_vehicle_deleted_at'),
    vehicleId: sql<number>`${vehicles.id}`.as('vehicle_id'),
    vehicleVim: sql<string>`${vehicles.vim}`.as('vehicle_vim'),
    vehicleYear: sql<number>`${vehicles.year}`.as('vehicle_year'),
    vehicleMake: sql<number>`${vehicles.make}`.as('vehicle_make'),
    vehicleModel: sql<number>`${vehicles.model}`.as('vehicle_model'),
    vehicleTrims: sql<number | null>`${vehicles.trims}`.as('vehicle_trims'),
    vehicleMileage: sql<number | null>`${vehicles.mileage}`.as('vehicle_mileage'),
    vehicleFuelTypePrimary: sql<string | null>`${vehicles.fuelTypePrimary}`.as('vehicle_fuel_type_primary'),
    vehicleType: sql<string | null>`${vehicles.type}`.as('vehicle_type'),
    vehicleNote: sql<string | null>`${vehicles.note}`.as('vehicle_note'),
    vehicleOwnership: sql<typeof vehicles.$inferSelect.ownership>`${vehicles.ownership}`.as('vehicle_ownership'),
    vehicleTitle: sql<typeof vehicles.$inferSelect.title>`${vehicles.title}`.as('vehicle_title'),
    vehiclePlate: sql<string | null>`${vehicles.plate}`.as('vehicle_plate'),
    vehiclePeopleRolesId: sql<number>`${vehicles.peopleRolesId}`.as('vehicle_people_roles_id'),
    vehicleLatitude: sql<string | null>`${vehicles.latitude}`.as('vehicle_latitude'),
    vehicleLongitude: sql<string | null>`${vehicles.longitude}`.as('vehicle_longitude'),
    vehicleCreatedAt: sql<Date>`${vehicles.createdAt}`.as('vehicle_created_at'),
    vehicleUpdatedAt: sql<Date | null>`${vehicles.updatedAt}`.as('vehicle_updated_at'),
    vehicleDeletedAt: sql<Date | null>`${vehicles.deletedAt}`.as('vehicle_deleted_at'),
  })
    .from(quotes)
    .leftJoin(orders, eq(orders.quotesId, quotes.id))
    .leftJoin(peopleRoles, eq(orders.peopleRolesId, peopleRoles.id))
    .innerJoin(ordersVehicles, eq(ordersVehicles.ordersId, orders.id))
    .innerJoin(vehicles, eq(vehicles.id, ordersVehicles.vehiclesId))
    .where(isNull(ordersVehicles.deletedAt)),
);

export const vwTbPeopleTbOrdersVehiclesAll = pgView('vw_tb_people_tb_orders_vehicles_all').as((qb) =>
  qb.select({
    id: people.id,
    name: people.name,
    urlPhoto: people.urlPhoto,
    email: people.email,
    note: people.note,
    type: people.type,
    createdAt: people.createdAt,
    updatedAt: people.updatedAt,
    deletedAt: people.deletedAt,
    orderId: sql<number | null>`${orders.id}`.as('order_id'),
    quotesId: orders.quotesId,
    cost: orders.cost,
    dtTowing: orders.dtTowing,
    dtOpen: orders.dtOpen,
    dtProcessing: orders.dtProcessing,
    dtClosed: orders.dtClosed,
    orderVehicleId: sql<number>`${ordersVehicles.id}`.as('order_vehicle_id'),
    addressId: ordersVehicles.addressesId,
    orderVehicleCreatedAt: sql<Date>`${ordersVehicles.createdAt}`.as('order_vehicle_created_at'),
    orderVehicleDeletedAt: sql<Date | null>`${ordersVehicles.deletedAt}`.as('order_vehicle_deleted_at'),
    vehicleId: sql<number>`${vehicles.id}`.as('vehicle_id'),
    vehicleVim: sql<string>`${vehicles.vim}`.as('vehicle_vim'),
    vehicleYear: sql<number>`${vehicles.year}`.as('vehicle_year'),
    vehicleMake: sql<number>`${vehicles.make}`.as('vehicle_make'),
    vehicleModel: sql<number>`${vehicles.model}`.as('vehicle_model'),
    vehicleTrims: sql<number | null>`${vehicles.trims}`.as('vehicle_trims'),
    vehicleMileage: sql<number | null>`${vehicles.mileage}`.as('vehicle_mileage'),
    vehicleFuelTypePrimary: sql<string | null>`${vehicles.fuelTypePrimary}`.as('vehicle_fuel_type_primary'),
    vehicleType: sql<string | null>`${vehicles.type}`.as('vehicle_type'),
    vehicleNote: sql<string | null>`${vehicles.note}`.as('vehicle_note'),
    vehicleOwnership: sql<typeof vehicles.$inferSelect.ownership>`${vehicles.ownership}`.as('vehicle_ownership'),
    vehicleTitle: sql<typeof vehicles.$inferSelect.title>`${vehicles.title}`.as('vehicle_title'),
    vehiclePlate: sql<string | null>`${vehicles.plate}`.as('vehicle_plate'),
    vehiclePeopleRolesId: sql<number>`${vehicles.peopleRolesId}`.as('vehicle_people_roles_id'),
    vehicleLatitude: sql<string | null>`${vehicles.latitude}`.as('vehicle_latitude'),
    vehicleLongitude: sql<string | null>`${vehicles.longitude}`.as('vehicle_longitude'),
    vehicleCreatedAt: sql<Date>`${vehicles.createdAt}`.as('vehicle_created_at'),
    vehicleUpdatedAt: sql<Date | null>`${vehicles.updatedAt}`.as('vehicle_updated_at'),
    vehicleDeletedAt: sql<Date | null>`${vehicles.deletedAt}`.as('vehicle_deleted_at'),
    ssn: people.ssn,
    birthDate: people.birthDate,
  })
    .from(people)
    .leftJoin(orders, sql`${orders.peopleRolesId} in (select ${peopleRoles.id} from ${peopleRoles} where ${peopleRoles.peopleId} = ${people.id})`)
    .innerJoin(ordersVehicles, eq(ordersVehicles.ordersId, orders.id))
    .innerJoin(vehicles, eq(vehicles.id, ordersVehicles.vehiclesId)),
);

export const vwTbPeopleTbOrdersVehicles = pgView('vw_tb_people_tb_orders_vehicles').as((qb) =>
  qb.select({
    id: people.id,
    name: people.name,
    urlPhoto: people.urlPhoto,
    email: people.email,
    note: people.note,
    type: people.type,
    createdAt: people.createdAt,
    updatedAt: people.updatedAt,
    deletedAt: people.deletedAt,
    orderId: sql<number | null>`${orders.id}`.as('order_id'),
    quotesId: orders.quotesId,
    cost: orders.cost,
    dtTowing: orders.dtTowing,
    dtOpen: orders.dtOpen,
    dtProcessing: orders.dtProcessing,
    dtClosed: orders.dtClosed,
    orderVehicleId: sql<number>`${ordersVehicles.id}`.as('order_vehicle_id'),
    addressId: ordersVehicles.addressesId,
    orderVehicleCreatedAt: sql<Date>`${ordersVehicles.createdAt}`.as('order_vehicle_created_at'),
    orderVehicleDeletedAt: sql<Date | null>`${ordersVehicles.deletedAt}`.as('order_vehicle_deleted_at'),
    vehicleId: sql<number>`${vehicles.id}`.as('vehicle_id'),
    vehicleVim: sql<string>`${vehicles.vim}`.as('vehicle_vim'),
    vehicleYear: sql<number>`${vehicles.year}`.as('vehicle_year'),
    vehicleMake: sql<number>`${vehicles.make}`.as('vehicle_make'),
    vehicleModel: sql<number>`${vehicles.model}`.as('vehicle_model'),
    vehicleTrims: sql<number | null>`${vehicles.trims}`.as('vehicle_trims'),
    vehicleMileage: sql<number | null>`${vehicles.mileage}`.as('vehicle_mileage'),
    vehicleFuelTypePrimary: sql<string | null>`${vehicles.fuelTypePrimary}`.as('vehicle_fuel_type_primary'),
    vehicleType: sql<string | null>`${vehicles.type}`.as('vehicle_type'),
    vehicleNote: sql<string | null>`${vehicles.note}`.as('vehicle_note'),
    vehicleOwnership: sql<typeof vehicles.$inferSelect.ownership>`${vehicles.ownership}`.as('vehicle_ownership'),
    vehicleTitle: sql<typeof vehicles.$inferSelect.title>`${vehicles.title}`.as('vehicle_title'),
    vehiclePlate: sql<string | null>`${vehicles.plate}`.as('vehicle_plate'),
    vehiclePeopleRolesId: sql<number>`${vehicles.peopleRolesId}`.as('vehicle_people_roles_id'),
    vehicleLatitude: sql<string | null>`${vehicles.latitude}`.as('vehicle_latitude'),
    vehicleLongitude: sql<string | null>`${vehicles.longitude}`.as('vehicle_longitude'),
    vehicleCreatedAt: sql<Date>`${vehicles.createdAt}`.as('vehicle_created_at'),
    vehicleUpdatedAt: sql<Date | null>`${vehicles.updatedAt}`.as('vehicle_updated_at'),
    vehicleDeletedAt: sql<Date | null>`${vehicles.deletedAt}`.as('vehicle_deleted_at'),
    ssn: people.ssn,
    birthDate: people.birthDate,
  })
    .from(people)
    .leftJoin(orders, sql`${orders.peopleRolesId} in (select ${peopleRoles.id} from ${peopleRoles} where ${peopleRoles.peopleId} = ${people.id})`)
    .innerJoin(ordersVehicles, eq(ordersVehicles.ordersId, orders.id))
    .innerJoin(vehicles, eq(vehicles.id, ordersVehicles.vehiclesId))
    .where(isNull(ordersVehicles.deletedAt)),
);

export const quotesPhotos = pgTable('tb_quotes_photos', {
  id: serial('id').primaryKey(),
  quotesId: integer('quotes_id').references(() => quotes.id),
  vehicleId: integer('vehicle_id').references(() => vehicles.id),
  urlPhoto: text('url_photo').notNull(),
  type: text('type').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

export const vwTbQuotesPhotosAll = pgView('vw_tb_quotes_photos_all').as((qb) =>
  qb.select({
    id: quotes.id,
    year: quotes.year,
    makeId: quotes.makeId,
    modelsId: quotes.modelsId,
    trimsId: quotes.trimsId,
    fullName: quotes.fullName,
    zipCode: quotes.zipCode,
    phone: quotes.phone,
    description: quotes.description,
    origemType: quotes.origemType,
    status: quotes.status,
    value: quotes.value,
    note: quotes.note,
    createdAt: quotes.createdAt,
    photoId: sql<number | null>`${quotesPhotos.id}`.as('photo_id'),
    vehicleId: quotesPhotos.vehicleId,
    urlPhoto: quotesPhotos.urlPhoto,
    photoType: sql<string | null>`${quotesPhotos.type}`.as('photo_type'),
    photoCreatedAt: sql<Date | null>`${quotesPhotos.createdAt}`.as('photo_created_at'),
    photoDeletedAt: sql<Date | null>`${quotesPhotos.deletedAt}`.as('photo_deleted_at'),
  })
    .from(quotes)
    .leftJoin(quotesPhotos, eq(quotesPhotos.quotesId, quotes.id)),
);

export const vwTbQuotesPhotos = pgView('vw_tb_quotes_photos').as((qb) =>
  qb.select({
    id: quotes.id,
    year: quotes.year,
    makeId: quotes.makeId,
    modelsId: quotes.modelsId,
    trimsId: quotes.trimsId,
    fullName: quotes.fullName,
    zipCode: quotes.zipCode,
    phone: quotes.phone,
    description: quotes.description,
    origemType: quotes.origemType,
    status: quotes.status,
    value: quotes.value,
    note: quotes.note,
    createdAt: quotes.createdAt,
    photoId: sql<number | null>`${quotesPhotos.id}`.as('photo_id'),
    vehicleId: quotesPhotos.vehicleId,
    urlPhoto: quotesPhotos.urlPhoto,
    photoType: sql<string | null>`${quotesPhotos.type}`.as('photo_type'),
    photoCreatedAt: sql<Date | null>`${quotesPhotos.createdAt}`.as('photo_created_at'),
    photoDeletedAt: sql<Date | null>`${quotesPhotos.deletedAt}`.as('photo_deleted_at'),
  })
    .from(quotes)
    .leftJoin(quotesPhotos, eq(quotesPhotos.quotesId, quotes.id))
    .where(isNull(quotesPhotos.deletedAt)),
);

export type Quote = typeof quotes.$inferSelect;

export type NewQuote = typeof quotes.$inferInsert;

export type Order = typeof orders.$inferSelect;

export type NewOrder = typeof orders.$inferInsert;

export type OrderVehicle = typeof ordersVehicles.$inferSelect;

export type NewOrderVehicle = typeof ordersVehicles.$inferInsert;

export type QuotePhoto = typeof quotesPhotos.$inferSelect;

export type NewQuotePhoto = typeof quotesPhotos.$inferInsert;
