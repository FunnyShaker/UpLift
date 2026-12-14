const express = require("express");
const Flight = require("../models/Flight");
const Booking = require("../models/Booking");
const router = express.Router();

/**
 * Online check-in by booking reference (the booking ID) and a name.
 * No login needed: the name has to match the booker or one of the passengers.
 *
 * A wrong booking reference and a wrong name get the same answer, so the
 * endpoint cannot be used to find out which booking IDs exist.
 */

const NOT_FOUND = "We couldn't find a booking with that booking reference and name. Please check both and try again.";
const MAX_NAME_LENGTH = 200;

const trimmed = (value) => (value === undefined || value === null ? "" : String(value).trim());

/** Validates the body; returns { error } or { bookingId, name }. */
function readInput(body = {}) {
  const bookingId = trimmed(body.bookingId);
  const name = trimmed(body.name);
  if (!bookingId || !name) {
    return { error: "Please enter both your booking reference ID and your name." };
  }
  if (!/^[1-9]\d*$/.test(bookingId)) {
    return { error: "Please enter a valid booking reference ID (numbers only)." };
  }
  if (name.length > MAX_NAME_LENGTH) {
    return { error: `Name must be at most ${MAX_NAME_LENGTH} characters.` };
  }
  return { bookingId, name };
}

/**
 * Finds the booking the name is allowed to see, and its flight.
 * Sends the error response itself and returns null when there is none.
 */
async function findBooking(req, res) {
  const input = readInput(req.body || {});
  if (input.error) {
    res.status(400).json({ message: input.error });
    return null;
  }

  const found = await Booking.findForCheckIn(input.bookingId);
  if (!found || !Booking.nameMatches(found.booking, input.name)) {
    res.status(404).json({ message: NOT_FOUND });
    return null;
  }

  const flight = await Flight.findById(found.booking.flightRecordId).catch((err) => {
    if (err.status === 404) return null;
    throw err;
  });
  return { ...found, flight };
}

/** Why this booking cannot be checked in, or null when it can (or already is). */
function ineligibility(booking, flight) {
  if (booking.status !== "Active") {
    return "This booking has been cancelled, so it cannot be checked in.";
  }
  if (booking.checkInStatus === Booking.CHECK_IN.checkedIn) return null;
  if (!flight) {
    return "The flight for this booking could not be found. Please contact support.";
  }
  const departure = Flight.departsAt(flight);
  if (!Number.isFinite(departure)) {
    return "The flight has an invalid departure date or time. Please contact support.";
  }
  if (departure <= Date.now()) {
    return "This flight has already departed, so it can no longer be checked in.";
  }
  return null;
}

/** What the check-in page shows: no user id, email or payment details. */
function details(booking, flight) {
  return {
    bookingId: booking.bookingId,
    fullName: booking.fullName,
    status: booking.status,
    checkInStatus: booking.checkInStatus,
    checkedInAt: booking.checkedInAt,
    passengers: booking.passengers.map((p) => ({ fullName: p?.fullName || "" })),
    flight: flight && {
      flightId: flight.flightId,
      airline: flight.airline,
      from: flight.from,
      to: flight.to,
      departureDate: flight.departureDate,
      departureTime: flight.departureTime,
      arrivalDate: flight.arrivalDate,
      arrivalTime: flight.arrivalTime,
      duration: flight.duration,
    },
  };
}

function handleError(res, err, action) {
  console.error(`Error in check-in (${action}):`, err);
  if (err.status === 429) {
    return res.status(503).json({ message: "The database is busy. Please wait a moment and try again." });
  }
  return res.status(500).json({ message: `Unable to ${action}. Please try again.` });
}

// Step 1: find the booking and show it before the user confirms.
router.post("/lookup", async (req, res) => {
  try {
    const found = await findBooking(req, res);
    if (!found) return;
    const { booking, flight } = found;

    const problem = ineligibility(booking, flight);
    if (problem) return res.status(409).json({ message: problem });

    const alreadyCheckedIn = booking.checkInStatus === Booking.CHECK_IN.checkedIn;
    return res.json({
      message: alreadyCheckedIn ? "Already checked in" : "Booking found. Please confirm your check-in.",
      alreadyCheckedIn,
      booking: details(booking, flight),
    });
  } catch (err) {
    return handleError(res, err, "find the booking");
  }
});

// Step 2: confirm. Every check is repeated, since step 1 proved nothing to this request.
router.post("/", async (req, res) => {
  try {
    const found = await findBooking(req, res);
    if (!found) return;
    const { booking, flight, checkInReady } = found;

    const problem = ineligibility(booking, flight);
    if (problem) return res.status(409).json({ message: problem });

    if (booking.checkInStatus === Booking.CHECK_IN.checkedIn) {
      return res.json({ message: "Already checked in", alreadyCheckedIn: true, booking: details(booking, flight) });
    }

    if (!checkInReady) {
      console.error(`Check-in refused: the Bookings table has no "${Booking.FIELDS.checkInStatus}" / "${Booking.FIELDS.checkedInAt}" columns.`);
      return res.status(503).json({ message: "Online check-in is not available yet. Please try again later." });
    }

    const checkedIn = await Booking.checkIn(booking);
    return res.json({
      message: "You're checked in! Have a great flight.",
      alreadyCheckedIn: false,
      booking: details(checkedIn, flight),
    });
  } catch (err) {
    return handleError(res, err, "complete check-in");
  }
});

module.exports = router;
