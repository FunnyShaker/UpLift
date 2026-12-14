import { useState } from "react"
import { useNavigate } from "react-router-dom"
import axios from "axios"
import "../App.css"

const API_URL = process.env.REACT_APP_API_URL

// Check in with a booking reference ID and a name. No login needed.
function CheckIn() {

  const [bookingId, setBookingId] = useState("")
  const [name, setName] = useState("")
  const [booking, setBooking] = useState(null)
  const [alreadyCheckedIn, setAlreadyCheckedIn] = useState(false)
  const [success, setSuccess] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const loggedIn = Boolean(localStorage.getItem("token"))

  const apiError = (err) =>
    err.response?.data?.message || "Something went wrong. Please try again."

  // Step 1: find the booking
  const handleLookup = async (e) => {
    e.preventDefault()
    setError("")

    if (!bookingId.trim() && !name.trim()) {
      setError("Please enter your booking reference ID and your name.")
      return
    }
    if (!bookingId.trim()) {
      setError("Please enter your booking reference ID.")
      return
    }
    if (!name.trim()) {
      setError("Please enter your name.")
      return
    }

    setLoading(true)
    try {
      const response = await axios.post(`${API_URL}/api/check-in/lookup`, {
        bookingId: bookingId.trim(),
        name: name.trim()
      })
      setBooking(response.data.booking)
      setAlreadyCheckedIn(response.data.alreadyCheckedIn)
    } catch (err) {
      setError(apiError(err))
    } finally {
      setLoading(false)
    }
  }

  // Step 2: confirm check-in
  const handleConfirm = async () => {
    if (loading) return
    setError("")
    setLoading(true)
    try {
      const response = await axios.post(`${API_URL}/api/check-in`, {
        bookingId: bookingId.trim(),
        name: name.trim()
      })
      setBooking(response.data.booking)
      setAlreadyCheckedIn(response.data.alreadyCheckedIn)
      if (!response.data.alreadyCheckedIn) setSuccess(response.data.message)
    } catch (err) {
      setError(apiError(err))
    } finally {
      setLoading(false)
    }
  }

  const startOver = () => {
    setBooking(null)
    setAlreadyCheckedIn(false)
    setSuccess("")
    setError("")
    setBookingId("")
    setName("")
  }

  const formatTime = (value) => value ? new Date(value).toLocaleString() : ""

  return (
    <div className="page">

      <div className="header">
        <div className="logo">Uplift</div>
        <button
          className="header-profile"
          onClick={() => navigate(loggedIn ? "/home" : "/")}
        >
          {loggedIn ? "Home" : "Sign In"}
        </button>
      </div>

      <div className="content">
        <div className="card">

          <h1>Flight Check-In</h1>

          {!booking && (
            <>
              <p>Enter your booking reference ID and the name of a passenger on the booking.</p>

              {error && <p className="error-text" role="alert">{error}</p>}

              <form onSubmit={handleLookup}>
                <div className="form-group">
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Booking Reference ID"
                    value={bookingId}
                    onChange={(e) => setBookingId(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <input
                    type="text"
                    placeholder="Full Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <button type="submit" disabled={loading}>
                  {loading ? "Finding booking..." : "Find Booking"}
                </button>
              </form>
            </>
          )}

          {booking && (
            <>
              <div className="check-in-details">
                <p><strong>Booking reference:</strong> {booking.bookingId}</p>
                {booking.flight && (
                  <>
                    <p>
                      <strong>Flight:</strong> {booking.flight.flightId} · {booking.flight.airline} · {booking.flight.from} → {booking.flight.to}
                    </p>
                    <p><strong>Date:</strong> {booking.flight.departureDate}</p>
                    <p><strong>Departure time:</strong> {booking.flight.departureTime}</p>
                  </>
                )}
                <p><strong>Passengers:</strong></p>
                <ul>
                  {booking.passengers.map((passenger, index) => (
                    <li key={index}>{passenger.fullName}</li>
                  ))}
                </ul>
              </div>

              {error && <p className="error-text" role="alert">{error}</p>}

              {success && (
                <p className="success-text" role="status">
                  {success}
                  {booking.checkedInAt && <><br />Checked in at {formatTime(booking.checkedInAt)}</>}
                </p>
              )}

              {alreadyCheckedIn && (
                <p className="success-text" role="status">
                  Already checked in
                  {booking.checkedInAt && <><br />Checked in at {formatTime(booking.checkedInAt)}</>}
                </p>
              )}

              {!success && !alreadyCheckedIn && (
                <button onClick={handleConfirm} disabled={loading}>
                  {loading ? "Checking in..." : "Confirm Check-In"}
                </button>
              )}

              <p className="link-text">
                <button type="button" className="check-in-link" onClick={startOver}>
                  Check in another booking
                </button>
              </p>
            </>
          )}

        </div>
      </div>

    </div>
  )
}

export default CheckIn
