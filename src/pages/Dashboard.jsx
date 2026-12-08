
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Users,
  CalendarDays,
  Clock,
  CheckCircle,
  TrendingUp,
  UserRound,
  ArrowUpRight,
  Activity,
  Stethoscope,
} from "lucide-react";

import "./Dashboard.css";

const PATIENT_KEY = "hospitalPatients";
const APPOINTMENT_KEY = "hospital_appointments";
const BILLING_KEY = "hospitalBillingData";

// Get today's local date in YYYY-MM-DD format
const getLocalDate = () => {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

// Safely convert stored data into an array
const getDataArray = (data) => {
  if (Array.isArray(data)) return data;

  if (!data || typeof data !== "object") return [];

  const possibleArrays = [
    data.patients,
    data.appointments,
    data.data,
    data.records,
    data.items,
    data.list,
  ];

  const foundArray = possibleArrays.find(Array.isArray);

  if (foundArray) return foundArray;

  return Object.values(data).filter(
    (item) => item && typeof item === "object"
  );
};

// Read LocalStorage safely
const readLocalStorageArray = (key) => {
  try {
    const savedData = localStorage.getItem(key);

    if (!savedData) return [];

    return getDataArray(JSON.parse(savedData));
  } catch (error) {
    console.error(`Unable to read ${key}:`, error);
    return [];
  }
};

// Normalize dates to YYYY-MM-DD
const normalizeDate = (value) => {
  if (!value) return "";

  const raw = String(value).trim();

  // ISO date or ISO date-time
  const isoMatch = raw.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})/
  );

  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);

    const parsed = new Date(year, month - 1, day);

    if (
      parsed.getFullYear() !== year ||
      parsed.getMonth() !== month - 1 ||
      parsed.getDate() !== day
    ) {
      return "";
    }

    return [
      year,
      String(month).padStart(2, "0"),
      String(day).padStart(2, "0"),
    ].join("-");
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
  const localMatch = raw.match(
    /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/
  );

  if (localMatch) {
    const day = Number(localMatch[1]);
    const month = Number(localMatch[2]);
    const year = Number(localMatch[3]);

    const parsed = new Date(year, month - 1, day);

    if (
      parsed.getFullYear() !== year ||
      parsed.getMonth() !== month - 1 ||
      parsed.getDate() !== day
    ) {
      return "";
    }

    return [
      year,
      String(month).padStart(2, "0"),
      String(day).padStart(2, "0"),
    ].join("-");
  }

  const parsed = new Date(raw);

  if (Number.isNaN(parsed.getTime())) return "";

  return [
    parsed.getFullYear(),
    String(parsed.getMonth() + 1).padStart(2, "0"),
    String(parsed.getDate()).padStart(2, "0"),
  ].join("-");
};

// Remove duplicate registered patients
const getUniquePatientCount = (patientList) => {
  const uniquePatients = new Set();

  patientList.forEach((patient, index) => {
    if (!patient || typeof patient !== "object") return;

    const details =
      patient.patientDetails ||
      patient.patientInfo ||
      patient.personalDetails ||
      {};

    const patientId =
      patient.id ||
      patient.patientId ||
      patient.patientID ||
      patient.registrationId ||
      details.id ||
      details.patientId;

    const phone =
      patient.phone ||
      patient.phoneNumber ||
      patient.mobile ||
      patient.mobileNumber ||
      details.phone ||
      details.phoneNumber;

    const name =
      patient.name ||
      patient.patientName ||
      patient.fullName ||
      details.name ||
      details.patientName;

    if (patientId) {
      uniquePatients.add(
        `ID:${String(patientId).trim().toLowerCase()}`
      );
    } else if (phone) {
      uniquePatients.add(
        `PHONE:${String(phone).replace(/\D/g, "")}`
      );
    } else if (name) {
      uniquePatients.add(
        `NAME:${String(name).trim().toLowerCase()}-${patient.age || details.age || ""}`
      );
    } else {
      uniquePatients.add(`RECORD:${index}`);
    }
  });

  return uniquePatients.size;
};

// Support Reception and Doctor date field names
const getDate = (item) => {
  return normalizeDate(
    item?.appointmentDate ||
    item?.date ||
    item?.bookingDate ||
    item?.scheduledDate ||
    item?.visitDate
  );
};

// Support different appointment time fields
const getTime = (item) => {
  return String(
    item?.appointmentTime ||
    item?.time ||
    item?.bookingTime ||
    item?.scheduledTime ||
    ""
  );
};

// Get patient name
const getPatientName = (appointment) => {
  const details =
    appointment?.patientDetails ||
    appointment?.patientInfo ||
    appointment?.personalDetails ||
    {};

  const patient =
    appointment?.patient &&
      typeof appointment.patient === "object"
      ? appointment.patient
      : {};

  return (
    appointment?.patientName ||
    appointment?.name ||
    patient.name ||
    details.name ||
    details.patientName ||
    (typeof appointment?.patient === "string"
      ? appointment.patient
      : "") ||
    "Unknown Patient"
  );
};
// Get patient ID from appointment
const getAppointmentPatientId = (appointment) => {
  const details =
    appointment?.patientDetails ||
    appointment?.patientInfo ||
    appointment?.personalDetails ||
    {};

  const patient =
    appointment?.patient &&
      typeof appointment.patient === "object"
      ? appointment.patient
      : {};

  return (
    appointment?.patientId ||
    appointment?.patientID ||
    details.patientId ||
    details.id ||
    patient.patientId ||
    patient.id ||
    ""
  );
};

// Get patient ID from billing record
const getBillPatientId = (bill) => {
  const details =
    bill?.patientDetails ||
    bill?.patientInfo ||
    {};

  return (
    bill?.patientId ||
    bill?.patientID ||
    details.patientId ||
    details.id ||
    ""
  );
};

// Normalize patient names for matching
const normalizePatientName = (name) =>
  String(name || "").trim().toLowerCase().replace(/\s+/g, " ");

// Determine bill payment status
const getBillPaymentStatus = (bill) => {
  const rawStatus = String(
    bill?.paymentStatus ||
    bill?.billStatus ||
    bill?.status ||
    ""
  ).trim().toLowerCase();

  const total = Number(
    bill?.totalAmount ??
    bill?.total ??
    bill?.amount ??
    bill?.billAmount ??
    0
  );

  const paid = Number(
    bill?.paidAmount ??
    bill?.amountPaid ??
    bill?.receivedAmount ??
    0
  );

  if (
    ["paid", "fully paid", "completed"].includes(rawStatus) ||
    (total > 0 && paid >= total)
  ) {
    return "Paid";
  }

  if (
    ["partial", "partially paid", "part-paid"].includes(rawStatus) ||
    (paid > 0 && total > paid)
  ) {
    return "Partial";
  }

  if (
    ["pending", "unpaid", "unpaid bill", "due"].includes(rawStatus) ||
    total > 0
  ) {
    return "Pending";
  }

  return "Pending";
};

// Find the matching bill for an appointment
const getAppointmentBillStatus = (appointment, bills) => {
  const appointmentPatientId = getAppointmentPatientId(appointment);
  const appointmentName = normalizePatientName(
    getPatientName(appointment)
  );

  const matchingBills = bills.filter((bill) => {
    const billPatientId = getBillPatientId(bill);

    // Prefer matching by patient ID
    if (appointmentPatientId && billPatientId) {
      return (
        String(appointmentPatientId).trim().toLowerCase() ===
        String(billPatientId).trim().toLowerCase()
      );
    }

    // Use patient name only when an ID is unavailable
    const billName = normalizePatientName(
      bill?.patientName ||
      bill?.name ||
      bill?.patient?.name
    );

    return (
      (!appointmentPatientId || !billPatientId) &&
      appointmentName !== "unknown patient" &&
      billName === appointmentName
    );
  });

  if (matchingBills.length === 0) {
    return "Unpaid";
  }

  // Prefer the latest bill when multiple bills exist
  matchingBills.sort((a, b) => {
    const dateA = normalizeDate(
      a.date || a.invoiceDate || a.billDate || a.createdAt
    );
    const dateB = normalizeDate(
      b.date || b.invoiceDate || b.billDate || b.createdAt
    );

    return dateB.localeCompare(dateA);
  });

  return getBillPaymentStatus(matchingBills[0]);
};
// Read appointment status
const getAppointmentStatus = (appointment) => {
  const rawStatus =
    appointment?.status ??
    appointment?.appointmentStatus ??
    appointment?.bookingStatus ??
    appointment?.appointment_status ??
    "";

  const status = String(rawStatus).trim().toLowerCase();

  return status || "pending";
};

const isPendingAppointment = (appointment) => {
  return [
    "pending",
    "scheduled",
    "booked",
    "waiting",
    "awaiting",
    "awaiting confirmation",
    "pending confirmation",
    "not confirmed",
  ].includes(getAppointmentStatus(appointment));
};

const isCompletedAppointment = (appointment) => {
  return getAppointmentStatus(appointment) === "completed";
};

const isConfirmedAppointment = (appointment) => {
  return getAppointmentStatus(appointment) === "confirmed";
};

const isCancelledAppointment = (appointment) => {
  const status = getAppointmentStatus(appointment);

  return status === "cancelled" || status === "canceled";
};

function Dashboard() {
  const [patients, setPatients] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [bills, setBills] = useState([]);

  // Default date range: today
  const [fromDate, setFromDate] = useState(getLocalDate);
  const [toDate, setToDate] = useState(getLocalDate);

  // Load shared LocalStorage data
  const loadDashboardData = useCallback(() => {
    const savedPatients = readLocalStorageArray(PATIENT_KEY);
    const savedAppointments = readLocalStorageArray(APPOINTMENT_KEY);
    const savedBills = readLocalStorageArray(BILLING_KEY);

    setPatients(savedPatients);
    setAppointments(savedAppointments);
    setBills(savedBills);
  }, []);

  // Initial load and automatic refresh
  useEffect(() => {
    loadDashboardData();

    const handleDataUpdate = () => {
      loadDashboardData();
    };

    const events = [
      "appointments-updated",
      "patients-updated",
      "doctor-data-updated",
      "hospital-data-updated",
      "billing-data-updated",
      "storage",
      "focus",
      "pageshow",
    ];

    events.forEach((eventName) => {
      window.addEventListener(eventName, handleDataUpdate);
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadDashboardData();
      }
    };

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      events.forEach((eventName) => {
        window.removeEventListener(eventName, handleDataUpdate);
      });

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [loadDashboardData]);

  // Total registered patients
  const totalPatientCount = useMemo(() => {
    return getUniquePatientCount(patients);
  }, [patients]);

  // Appointments within selected date range
  const filteredAppointments = useMemo(() => {
    if (!fromDate || !toDate || fromDate > toDate) {
      return [];
    }

    return appointments.filter((item) => {
      const appointmentDate = getDate(item);

      return (
        appointmentDate &&
        appointmentDate >= fromDate &&
        appointmentDate <= toDate
      );
    });
  }, [appointments, fromDate, toDate]);

  // Pending appointments in selected range
  const pendingAppointments = useMemo(() => {
    return filteredAppointments.filter(isPendingAppointment);
  }, [filteredAppointments]);

  // Completed appointments in selected range
  const completedAppointments = useMemo(() => {
    return filteredAppointments.filter(isCompletedAppointment);
  }, [filteredAppointments]);

  // Confirmed appointments in selected range
  const confirmedAppointments = useMemo(() => {
    return filteredAppointments.filter(isConfirmedAppointment);
  }, [filteredAppointments]);

  // Cancelled appointments in selected range
  const cancelledAppointments = useMemo(() => {
    return filteredAppointments.filter(isCancelledAppointment);
  }, [filteredAppointments]);

  // Sort appointments by date and time
  const sortedAppointments = useMemo(() => {
    return [...filteredAppointments].sort((a, b) => {
      const dateA = `${getDate(a)}T${getTime(a) || "00:00"}`;
      const dateB = `${getDate(b)}T${getTime(b) || "00:00"}`;

      return dateA.localeCompare(dateB);
    });
  }, [filteredAppointments]);

  // Latest five appointments in selected range
  const recentAppointments = useMemo(() => {
    return [...sortedAppointments].reverse().slice(0, 5);
  }, [sortedAppointments]);

  // Schedule in selected range
  const schedule = sortedAppointments;

  // Format time
  const formatTime = (time) => {
    if (!time) return "Not set";

    const value = String(time).trim();

    if (/AM|PM/i.test(value)) {
      return value;
    }

    const match = value.match(/^(\d{1,2}):(\d{2})/);

    if (!match) return value;

    const hours = Number(match[1]);
    const minutes = Number(match[2]);

    if (hours > 23 || hours < 0 || minutes > 59) {
      return value;
    }

    const date = new Date();

    date.setHours(hours, minutes, 0, 0);

    return date.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Format date
  const formatDate = (date) => {
    if (!date) return "-";

    const normalized = normalizeDate(date);

    if (!normalized) return date;

    const [year, month, day] = normalized.split("-").map(Number);

    const parsed = new Date(year, month - 1, day);

    return parsed.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // Date range heading
  const getSelectedDateLabel = () => {
    if (fromDate === toDate) {
      return formatDate(fromDate);
    }

    return `${formatDate(fromDate)} - ${formatDate(toDate)}`;
  };

  // Reset filters to today
  const resetDateFilter = () => {
    const today = getLocalDate();

    setFromDate(today);
    setToDate(today);
  };

  // Validate From Date
  const handleFromDateChange = (value) => {
    if (!value) return;

    if (value > toDate) {
      setToDate(value);
    }

    setFromDate(value);
  };

  // Validate To Date
  const handleToDateChange = (value) => {
    if (!value) return;

    if (value < fromDate) {
      setFromDate(value);
    }

    setToDate(value);
  };

  // Status CSS class
  const getStatusClass = (appointment) => {
    return getAppointmentStatus(appointment).replace(/\s+/g, "-");
  };

  // Display status
  const getStatusLabel = (appointment) => {
    const status = getAppointmentStatus(appointment);

    return status.charAt(0).toUpperCase() + status.slice(1);
  };

  return (
    <div className="dashboard-page">
      {/* Welcome Section */}
      <section className="welcome-banner">
        <div>
          <span className="welcome-tag">
            <Stethoscope size={15} />
            DOCTOR PORTAL
          </span>

          <h1>Welcome Back, Doctor!</h1>

          <p>
            Here's what's happening with your hospital today.
          </p>

          <div className="welcome-date">
            <CalendarDays size={17} />

            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </div>
        </div>

        <div className="welcome-icon">
          <Activity size={65} />
        </div>
      </section>

      {/* Statistics Cards */}
      <section className="dashboard-stats">
        {/* Total Patients */}
        <div className="stat-card">
          <div className="stat-top">
            <div className="stat-icon blue">
              <Users size={23} />
            </div>

            <span className="stat-trend">
              <ArrowUpRight size={15} />
              Patients
            </span>
          </div>

          <h2>{totalPatientCount}</h2>
          <p>Total Patients</p>
        </div>

        {/* Appointments */}
        <div className="stat-card">
          <div className="stat-top">
            <div className="stat-icon purple">
              <CalendarDays size={23} />
            </div>

            <span className="stat-trend">
              <ArrowUpRight size={15} />
              Selected Period
            </span>
          </div>

          <h2>{filteredAppointments.length}</h2>
          <p>Appointments</p>
        </div>

        {/* Pending Appointments */}
        <div className="stat-card">
          <div className="stat-top">
            <div className="stat-icon orange">
              <Clock size={23} />
            </div>

            <span className="stat-trend">Waiting</span>
          </div>

          <h2>{pendingAppointments.length}</h2>
          <p>Pending Appointments</p>
        </div>

        {/* Completed */}
        <div className="stat-card">
          <div className="stat-top">
            <div className="stat-icon green">
              <CheckCircle size={23} />
            </div>

            <span className="stat-trend">Finished</span>
          </div>

          <h2>{completedAppointments.length}</h2>
          <p>Completed Appointments</p>
        </div>
      </section>

      {/* Appointment Overview */}
      <section className="dashboard-section">
        <div className="section-heading">
          <div>
            <h2>Appointment Overview</h2>

            <p>
              Appointment status summary for {getSelectedDateLabel()}
            </p>
          </div>

          {/* Date Filters */}
          <div className="dashboard-date-filter">
            <div className="dashboard-date-field">
              <label htmlFor="dashboard-from-date">
                From Date
              </label>

              <input
                id="dashboard-from-date"
                type="date"
                value={fromDate}
                max={toDate}
                onChange={(e) =>
                  handleFromDateChange(e.target.value)
                }
              />
            </div>

            <div className="dashboard-date-field">
              <label htmlFor="dashboard-to-date">
                To Date
              </label>

              <input
                id="dashboard-to-date"
                type="date"
                value={toDate}
                min={fromDate}
                onChange={(e) =>
                  handleToDateChange(e.target.value)
                }
              />
            </div>

            <button
              type="button"
              className="dashboard-today-button"
              onClick={resetDateFilter}
            >
              Today
            </button>
          </div>
        </div>

        {/* Overview Cards */}
        <div className="overview-grid">
          <div className="overview-card">
            <div className="overview-icon confirmed">
              <CheckCircle size={21} />
            </div>

            <div>
              <h3>{confirmedAppointments.length}</h3>
              <p>Confirmed</p>
            </div>
          </div>

          <div className="overview-card">
            <div className="overview-icon pending">
              <Clock size={21} />
            </div>

            <div>
              <h3>{pendingAppointments.length}</h3>
              <p>Pending</p>
            </div>
          </div>

          <div className="overview-card">
            <div className="overview-icon completed">
              <TrendingUp size={21} />
            </div>

            <div>
              <h3>{completedAppointments.length}</h3>
              <p>Completed</p>
            </div>
          </div>

          <div className="overview-card">
            <div className="overview-icon cancelled">
              <Users size={21} />
            </div>

            <div>
              <h3>{cancelledAppointments.length}</h3>
              <p>Cancelled</p>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Appointments and Schedule */}
      <section className="dashboard-bottom">
        {/* Recent Appointments */}
        <div className="dashboard-panel recent-panel">
          <div className="section-heading">
            <div>
              <h2>Recent Appointments</h2>

              <p>
                Appointments from {getSelectedDateLabel()}
              </p>
            </div>
          </div>

          {recentAppointments.length === 0 ? (
            <div className="dashboard-empty">
              <CalendarDays size={35} />

              <h3>No appointments found</h3>

              <p>
                There are no appointments in the selected date range.
              </p>
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Status</th>
                    <th>Bill Status</th>
                  </tr>
                </thead>

                <tbody>
                  {recentAppointments.map((appointment, index) => (
                    <tr
                      key={
                        appointment.id ||
                        appointment.appointmentId ||
                        `${getPatientName(appointment)}-${index}`
                      }
                    >
                      <td>
                        <div className="patient-cell">
                          <div className="patient-avatar">
                            <UserRound size={17} />
                          </div>

                          <span>
                            {getPatientName(appointment)}
                          </span>
                        </div>
                      </td>

                      <td>{formatDate(getDate(appointment))}</td>

                      <td>{formatTime(getTime(appointment))}</td>

                      <td>
                        <span
                          className={`status-badge ${getStatusClass(
                            appointment
                          )}`}
                        >
                          {getStatusLabel(appointment)}
                        </span>
                      </td>
                      <td>
                        {(() => {
                          const billStatus = getAppointmentBillStatus(appointment, bills);

                          return (
                            <span
                              className={`bill-status-badge ${billStatus
                                .toLowerCase()
                                .replace(/\s+/g, "-")}`}
                            >
                              {billStatus}
                            </span>
                          );
                        })()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Appointment Schedule */}
        <div className="dashboard-panel schedule-panel">
          <div className="section-heading">
            <div>
              <h2>Appointment Schedule</h2>

              <p>
                Patient schedule from {getSelectedDateLabel()}
              </p>
            </div>

            <span className="schedule-count">
              {schedule.length} Visits
            </span>
          </div>

          {schedule.length === 0 ? (
            <div className="dashboard-empty">
              <Clock size={35} />

              <h3>No visits found</h3>

              <p>
                Your schedule is currently clear for this date range.
              </p>
            </div>
          ) : (
            <div className="schedule-list">
              {schedule.map((appointment, index) => (
                <div
                  className="schedule-item"
                  key={
                    appointment.id ||
                    appointment.appointmentId ||
                    `${getPatientName(appointment)}-${index}`
                  }
                >
                  <div className="schedule-time">
                    {formatTime(getTime(appointment))}
                  </div>

                  <div className="schedule-line"></div>

                  <div className="schedule-details">
                    <h4>{getPatientName(appointment)}</h4>

                    <p>
                      {formatDate(getDate(appointment))}
                      {" · "}
                      {appointment.reason ||
                        appointment.department ||
                        "General Consultation"}
                    </p>

                    <span
                      className={`status-badge ${getStatusClass(
                        appointment
                      )}`}
                    >
                      {getStatusLabel(appointment)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default Dashboard;
