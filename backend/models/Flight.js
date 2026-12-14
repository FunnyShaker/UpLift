const { listAllRecords, findRecord, getRecord, whereEquals } = require("../db/nocodb");

/**
 * Flights table (NocoDB).
 *
 * FIELDS maps NocoDB's column titles to the names used everywhere else in the
 * app. If the database designer renames a column in NocoDB, this is the only
 * place that needs to change.
 */
const FIELDS = {
  flightId: "flight ID",
  airline: "airline",
  from: "from",
  to: "to",
  departureDate: "departure date",
  departureTime: "departure time",
  arrivalDate: "arrival date",
  arrivalTime: "arrival time",
  duration: "duration",
  price: "price",
  isActive: "is active",
  seatPreferences: "seat preferences",
  cabinClasses: "cabin classes",
};

function selectValues(value) {
  const options = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  return options.map((option) => option.trim()).filter(Boolean);
}

/** "2026-04-15T00:00:00Z" or "2026-04-15" -> "2026-04-15" */
function toDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

/** NocoDB returns "08:00:00"; the app has always used "08:00". */
function toTime(value) {
  return value ? String(value).slice(0, 5) : "";
}

function toFlight(record) {
  return {
    id: record.Id,
    flightId: record[FIELDS.flightId],
    airline: record[FIELDS.airline],
    from: record[FIELDS.from],
    to: record[FIELDS.to],
    departureDate: toDate(record[FIELDS.departureDate]),
    departureTime: toTime(record[FIELDS.departureTime]),
    arrivalDate: toDate(record[FIELDS.arrivalDate]),
    arrivalTime: toTime(record[FIELDS.arrivalTime]),
    duration: record[FIELDS.duration],
    price: Number(record[FIELDS.price]) || 0,
    isActive: Boolean(record[FIELDS.isActive]),
    availableSeatPreferences: selectValues(record[FIELDS.seatPreferences]),
    availableCabinClasses: selectValues(record[FIELDS.cabinClasses]),
    createdAt: record.CreatedAt,
    updatedAt: record.UpdatedAt,
  };
}

/** Active flights, optionally filtered by route and departure date. */
async function find({ from, to, date, airlines = [], seat, cabinClass } = {}) {
  const conditions = [];
  if (from) conditions.push([FIELDS.from, String(from).toUpperCase()]);
  if (to) conditions.push([FIELDS.to, String(to).toUpperCase()]);
  // "departure date" is a Date column, which NocoDB filters with exactDate
  if (date) conditions.push([FIELDS.departureDate, date, "exactDate"]);

  const records = await listAllRecords("flights", {
    where: conditions.length ? whereEquals(conditions) : undefined,
    sort: `${FIELDS.departureTime},Id`,
  });

  // "is active" is a checkbox, which NocoDB stores as true/false or 1/0
  // depending on the column setup. Filtering it here instead of in the query
  // keeps the search working either way.
  return records.map(toFlight).filter((flight) =>
    flight.isActive &&
    (airlines.length === 0 || airlines.includes(flight.airline)) &&
    (!seat || flight.availableSeatPreferences.includes(seat)) &&
    (!cabinClass || flight.availableCabinClasses.includes(cabinClass))
  );
}

/**
 * Flights back the other way for a round trip: the reverse of from -> to, on
 * the return date when there is one. Without both ends of the route there is
 * no "way back" to look for.
 */
async function findReturn({ from, to, returnDate, airlines, seat, cabinClass } = {}) {
  if (!from || !to) return [];
  return find({ from: to, to: from, date: returnDate, airlines, seat, cabinClass });
}

/** One active flight by its business id ("f1"), or null. */
async function findByFlightId(flightId) {
  const record = await findRecord("flights", {
    where: whereEquals([[FIELDS.flightId, flightId]]),
  });

  if (!record) return null;

  const flight = toFlight(record);
  return flight.isActive ? flight : null;
}

/** One flight by its NocoDB record id (what Links columns point at), or null. */
async function findById(id) {
  if (!id) return null;

  const record = await getRecord("flights", id);
  return record && record[FIELDS.flightId] ? toFlight(record) : null;
}

/**
 * Departure as a timestamp in ms, or NaN when the date or time is missing or
 * malformed. Dates in this project have no airport timezone; UTC is used throughout.
 */
function departsAt(flight) {
  return Date.parse(`${flight.departureDate}T${flight.departureTime}:00Z`);
}

module.exports = { FIELDS, find, findReturn, findByFlightId, findById, toFlight, departsAt };
