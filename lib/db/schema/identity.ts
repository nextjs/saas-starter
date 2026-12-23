import {
  pgTable,
  serial,
  varchar,
  text,
  date,
  timestamp,
  integer,
  pgEnum,
  index,
  uniqueIndex,
  pgView,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { eq, isNull, sql } from 'drizzle-orm';

export const addresses = pgTable('tb_addresses', {
  id: serial('id').primaryKey(),
  addressLine1: text('address_line1'),
  addressLine2: text('address_line2'),
  city: text('city').notNull(),
  state: text('state').notNull(),
  postalCode: text('postal_code').notNull(),
  countryCode: text('country_code').notNull(),
  addressType: text('address_type'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at'),
  deletedAt: timestamp('deleted_at'),
});

export const peopleType = pgEnum('people_type', ['llc', 'person']);

export const people = pgTable('tb_people', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 100 }),
  email: varchar('email', { length: 255 }).notNull(),
  passwordHash: text('password_hash'),
  emailVerifiedAt: timestamp('email_verified_at'),
  urlPhoto: text('url_photo'),
  ssn: text('ssn'),
  birthDate: date('birth_date'),
  note: text('note'),
  type: peopleType('type').notNull().default('person'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at'),
  deletedAt: timestamp('deleted_at'),
}, (table) => [
  index('tb_people_email_idx').on(table.email),
  uniqueIndex('tb_people_account_email_unique').on(table.email)
    .where(sql`${table.passwordHash} is not null`),
]);

export const systems = pgTable('tb_systems', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

export const vwTbSystemsAll = pgView('vw_tb_systems_all').as((qb) =>
  qb.select({
    id: systems.id,
    name: systems.name,
    description: systems.description,
    createdAt: systems.createdAt,
    deletedAt: systems.deletedAt,
  }).from(systems),
);

export const vwTbSystems = pgView('vw_tb_systems').as((qb) =>
  qb.select({
    id: systems.id,
    name: systems.name,
    description: systems.description,
    createdAt: systems.createdAt,
    deletedAt: systems.deletedAt,
  })
    .from(systems)
    .where(isNull(systems.deletedAt)),
);

export const roles = pgTable('tb_roles', {
  id: serial('id').primaryKey(),
  systemsId: integer('systems_id')
    .notNull()
    .references(() => systems.id),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

export const vwTbSystemsRolesAll = pgView('vw_tb_systems_roles_all').as((qb) =>
  qb.select({
    id: roles.id,
    systemsId: sql<number>`${systems.id}`.as('systems_id'),
    systemName: sql<string>`${systems.name}`.as('system_name'),
    systemDescription: sql<string | null>`${systems.description}`.as('system_description'),
    name: roles.name,
    description: roles.description,
    createdAt: roles.createdAt,
    deletedAt: roles.deletedAt,
    systemCreatedAt: sql<Date>`${systems.createdAt}`.mapWith(systems.createdAt).as('system_created_at'),
    systemDeletedAt: sql<Date | null>`${systems.deletedAt}`.mapWith(systems.deletedAt).as('system_deleted_at'),
  })
    .from(systems)
    .leftJoin(roles, eq(roles.systemsId, systems.id)),
);

export const vwTbSystemsRoles = pgView('vw_tb_systems_roles').as((qb) =>
  qb.select({
    id: roles.id,
    systemsId: sql<number>`${systems.id}`.as('systems_id'),
    systemName: sql<string>`${systems.name}`.as('system_name'),
    systemDescription: sql<string | null>`${systems.description}`.as('system_description'),
    name: roles.name,
    description: roles.description,
    createdAt: roles.createdAt,
    deletedAt: roles.deletedAt,
    systemCreatedAt: sql<Date>`${systems.createdAt}`.mapWith(systems.createdAt).as('system_created_at'),
    systemDeletedAt: sql<Date | null>`${systems.deletedAt}`.mapWith(systems.deletedAt).as('system_deleted_at'),
  })
    .from(systems)
    .leftJoin(roles, eq(roles.systemsId, systems.id))
    .where(isNull(roles.deletedAt)),
);

export const peopleRoles = pgTable('tb_people_roles', {
  id: serial('id').primaryKey(),
  peopleId: integer('people_id')
    .notNull()
    .references(() => people.id),
  rolesId: integer('roles_id')
    .notNull()
    .references(() => roles.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
}, (table) => [
  uniqueIndex('tb_people_roles_active_unique').on(table.peopleId, table.rolesId)
    .where(isNull(table.deletedAt)),
]);

export const vwTbPeopleAll = pgView('vw_tb_people_all').as((qb) =>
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
    ssn: people.ssn,
    birthDate: people.birthDate,
  })
    .from(people),
);

export const vwTbPeople = pgView('vw_tb_people').as((qb) =>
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
    ssn: people.ssn,
    birthDate: people.birthDate,
  })
    .from(people)
    .where(isNull(people.deletedAt)),
);

export const peopleAddresses = pgTable('tb_people_addresses', {
  peopleId: integer('people_id')
    .notNull()
    .references(() => people.id),
  addressesId: integer('addresses_id')
    .notNull()
    .references(() => addresses.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
});

export const vwTbPeopleAddressesAll = pgView('vw_tb_people_addresses_all').as((qb) =>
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
    addressId: sql<number>`${addresses.id}`.as('address_id'),
    addressLine1: addresses.addressLine1,
    addressLine2: addresses.addressLine2,
    city: addresses.city,
    state: addresses.state,
    postalCode: addresses.postalCode,
    countryCode: addresses.countryCode,
    addressType: addresses.addressType,
    addressCreatedAt: sql<Date>`${addresses.createdAt}`.as('address_created_at'),
    addressUpdatedAt: sql<Date | null>`${addresses.updatedAt}`.as('address_updated_at'),
    addressDeletedAt: sql<Date | null>`${addresses.deletedAt}`.as('address_deleted_at'),
    linkCreatedAt: sql<Date | null>`${peopleAddresses.createdAt}`.as('link_created_at'),
    linkDeletedAt: sql<Date | null>`${peopleAddresses.deletedAt}`.as('link_deleted_at'),
    ssn: people.ssn,
    birthDate: people.birthDate,
  })
    .from(people)
    .leftJoin(peopleAddresses, eq(peopleAddresses.peopleId, people.id))
    .innerJoin(addresses, eq(addresses.id, peopleAddresses.addressesId)),
);

export const vwTbPeopleAddresses = pgView('vw_tb_people_addresses').as((qb) =>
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
    addressId: sql<number>`${addresses.id}`.as('address_id'),
    addressLine1: addresses.addressLine1,
    addressLine2: addresses.addressLine2,
    city: addresses.city,
    state: addresses.state,
    postalCode: addresses.postalCode,
    countryCode: addresses.countryCode,
    addressType: addresses.addressType,
    addressCreatedAt: sql<Date>`${addresses.createdAt}`.as('address_created_at'),
    addressUpdatedAt: sql<Date | null>`${addresses.updatedAt}`.as('address_updated_at'),
    addressDeletedAt: sql<Date | null>`${addresses.deletedAt}`.as('address_deleted_at'),
    linkCreatedAt: sql<Date | null>`${peopleAddresses.createdAt}`.as('link_created_at'),
    linkDeletedAt: sql<Date | null>`${peopleAddresses.deletedAt}`.as('link_deleted_at'),
    ssn: people.ssn,
    birthDate: people.birthDate,
  })
    .from(people)
    .leftJoin(peopleAddresses, eq(peopleAddresses.peopleId, people.id))
    .innerJoin(addresses, eq(addresses.id, peopleAddresses.addressesId))
    .where(isNull(peopleAddresses.deletedAt)),
);

export const menus = pgTable('tb_menus', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 100 }).notNull(),
  url: text('url'),
  menuId: integer('menu_id').references((): AnyPgColumn => menus.id),
  systemsId: integer('systems_id').references(() => systems.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  deletedAt: timestamp('deleted_at'),
  menuKey: varchar('menu_key', { length: 100 }),
  translationKey: varchar('translation_key', { length: 100 }),
  icon: varchar('icon', { length: 100 }),
  displayOrder: integer('display_order').notNull().default(0),
}, (table) => [
  uniqueIndex('tb_menus_menu_key_unique').on(table.menuKey),
]);

export type Address = typeof addresses.$inferSelect;

export type NewAddress = typeof addresses.$inferInsert;

export type People = typeof people.$inferSelect;

export type NewPeople = typeof people.$inferInsert;

export type System = typeof systems.$inferSelect;

export type NewSystem = typeof systems.$inferInsert;

export type Role = typeof roles.$inferSelect;

export type NewRole = typeof roles.$inferInsert;

export type PeopleRole = typeof peopleRoles.$inferSelect;

export type NewPeopleRole = typeof peopleRoles.$inferInsert;

export type PeopleAddress = typeof peopleAddresses.$inferSelect;

export type NewPeopleAddress = typeof peopleAddresses.$inferInsert;

export type Menu = typeof menus.$inferSelect;

export type NewMenu = typeof menus.$inferInsert;
