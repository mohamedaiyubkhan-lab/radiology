
import React, { useEffect, useMemo, useState, useCallback } from "react";

import {
  Search,
  ScanLine,
  Users,
  ClipboardList,
  Clock,
  CheckCircle,
  CalendarDays,
  UserRound,
} from "lucide-react";

import "./DoctorRequest.css";

const MEDICAL_RECORD_KEY = "doctorMedicalRecords";
const STATUS_KEY = "radiologyRequestStatuses";

const SCAN_OPTIONS = [
  "X-Ray",
  "Chest X-Ray",
  "CT Scan",
  "MRI",
  "Ultrasound",
  "Mammography",
  "PET Scan",
  "ECG",
  "Echocardiogram",
];

// Get today's date in local YYYY-MM-DD format
const getLocalDate = () => {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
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

  // Fallback for other parseable date values
  const parsed = new Date(raw);

  if (Number.isNaN(parsed.getTime())) return "";

  return [
    parsed.getFullYear(),
    String(parsed.getMonth() + 1).padStart(2, "0"),
    String(parsed.getDate()).padStart(2, "0"),
  ].join("-");
};

// Format date for display
function formatDate(value) {
  const normalized = normalizeDate(value);

  if (!normalized) return "Not available";

  const [year, month, day] = normalized.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
}

// Read saved medical records safely
function getSavedRecords() {
  try {
    const saved = localStorage.getItem(MEDICAL_RECORD_KEY);
    const parsed = saved ? JSON.parse(saved) : [];

    if (Array.isArray(parsed)) return parsed;

    if (parsed && typeof parsed === "object") {
      const possibleArrays = [
        parsed.records,
        parsed.data,
        parsed.items,
        parsed.list,
      ];

      return possibleArrays.find(Array.isArray) || [];
    }

    return [];
  } catch (error) {
    console.error(
      "Unable to load doctor medical records:",
      error
    );

    return [];
  }
}

// Read radiology statuses safely
function getSavedStatuses() {
  try {
    const saved = localStorage.getItem(STATUS_KEY);
    const parsed = saved ? JSON.parse(saved) : {};

    return parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed)
      ? parsed
      : {};
  } catch (error) {
    console.error(
      "Unable to load radiology statuses:",
      error
    );

    return {};
  }
}

// Get nested patient details
const getPatientDetails = (record) => {
  return (
    record?.patientDetails ||
    record?.patientInfo ||
    record?.personalDetails ||
    (typeof record?.patient === "object"
      ? record.patient
      : {}) ||
    {}
  );
};

// Get patient name
const getPatientName = (record) => {
  const details = getPatientDetails(record);

  return (
    record?.patientName ||
    record?.patient ||
    record?.name ||
    details.name ||
    details.patientName ||
    "Unknown Patient"
  );
};

// Get patient ID
const getPatientId = (record) => {
  const details = getPatientDetails(record);

  return (
    record?.patientId ||
    record?.patientID ||
    record?.patient_id ||
    details.patientId ||
    details.patientID ||
    details.id ||
    "Not available"
  );
};

// Get doctor name
const getDoctorName = (record) => {
  return (
    record?.doctorName ||
    record?.doctor ||
    record?.consultantName ||
    record?.requestedBy ||
    "Not available"
  );
};

// Get diagnosis
const getDiagnosis = (record) => {
  return (
    record?.diagnosis ||
    record?.clinicalDiagnosis ||
    record?.reason ||
    "Not available"
  );
};

// Get request date
const getRequestDate = (record) => {
  return (
    record?.createdAt ||
    record?.recordDate ||
    record?.requestDate ||
    record?.date ||
    record?.createdDate ||
    record?.updatedAt ||
    ""
  );
};

// Get radiology scans from different data formats
function getRadiologyScans(value) {
  let scans = [];

  if (Array.isArray(value)) {
    scans = value;
  } else if (typeof value === "string" && value.trim()) {
    scans = value.split(",");
  }

  return scans
    .map((item) => {
      if (typeof item === "string") {
        return {
          scanName: item.trim(),
          priority: "Normal",
        };
      }

      if (item && typeof item === "object") {
        return {
          scanName: String(
            item.scanName ||
            item.testName ||
            item.name ||
            item.test ||
            item.scanType ||
            ""
          ).trim(),

          priority: String(
            item.priority || "Normal"
          ).trim(),
        };
      }

      return null;
    })
    .filter((scan) => scan && scan.scanName);
}

// Get request status
const getRequestStatus = (status) => {
  const allowedStatuses = [
    "Pending",
    "Approved",
    "In Progress",
    "Completed",
    "Cancelled",
  ];

  return allowedStatuses.includes(status)
    ? status
    : "Pending";
};

function DoctorRequest() {
  const [records, setRecords] = useState(getSavedRecords);
  const [statuses, setStatuses] = useState(getSavedStatuses);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  // Default date range: today
  const [fromDate, setFromDate] = useState(getLocalDate);
  const [toDate, setToDate] = useState(getLocalDate);

  // Load updated data from LocalStorage
  const loadData = useCallback(() => {
    setRecords(getSavedRecords());
    setStatuses(getSavedStatuses());
  }, []);

  // Initial load and automatic refresh
  useEffect(() => {
    loadData();

    const events = [
      "storage",
      "doctor-data-updated",
      "hospital-data-updated",
      "radiology-data-updated",
      "radiology-request-updated",
      "focus",
      "pageshow",
    ];

    const updateData = () => {
      loadData();
    };

    events.forEach((eventName) => {
      window.addEventListener(eventName, updateData);
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadData();
      }
    };

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      events.forEach((eventName) => {
        window.removeEventListener(eventName, updateData);
      });

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [loadData]);

  // Save radiology request statuses separately
  useEffect(() => {
    try {
      localStorage.setItem(
        STATUS_KEY,
        JSON.stringify(statuses)
      );
    } catch (error) {
      console.error(
        "Unable to save radiology request statuses:",
        error
      );
    }
  }, [statuses]);

  // Build radiology requests from Doctor Medical Records
  const requests = useMemo(() => {
    return records.flatMap((record, recordIndex) => {
      const scans = getRadiologyScans(
        record?.radiologyRequests
      );

      return scans.map((scan, scanIndex) => {
        const requestId =
          `${record.id ?? recordIndex}-${scanIndex}-${scan.scanName}`;

        return {
          requestId,

          patientName: getPatientName(record),

          patientId: getPatientId(record),

          doctorName: getDoctorName(record),

          diagnosis: getDiagnosis(record),

          scanName: scan.scanName,

          priority: scan.priority,

          requestDate: getRequestDate(record),

          normalizedDate: normalizeDate(
            getRequestDate(record)
          ),

          status: getRequestStatus(
            statuses[requestId]
          ),
        };
      });
    });
  }, [records, statuses]);

  // Filter requests by selected date range
  const dateFilteredRequests = useMemo(() => {
    if (
      !fromDate ||
      !toDate ||
      fromDate > toDate
    ) {
      return [];
    }

    return requests.filter((request) => {
      const requestDate = request.normalizedDate;

      return (
        requestDate &&
        requestDate >= fromDate &&
        requestDate <= toDate
      );
    });
  }, [requests, fromDate, toDate]);

  // Apply search and status filters within selected date range
  const filteredRequests = useMemo(() => {
    const query = search.trim().toLowerCase();

    return dateFilteredRequests.filter((request) => {
      const matchesSearch = [
        request.patientName,
        request.patientId,
        request.doctorName,
        request.scanName,
        request.diagnosis,
        request.priority,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);

      const matchesStatus =
        statusFilter === "All" ||
        request.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [dateFilteredRequests, search, statusFilter]);

  // Statistics based on selected date range
  const totalCount = dateFilteredRequests.length;

  const pendingCount = dateFilteredRequests.filter(
    (request) =>
      request.status === "Pending" ||
      request.status === "In Progress"
  ).length;

  const completedCount = dateFilteredRequests.filter(
    (request) => request.status === "Completed"
  ).length;

  const patientCount = new Set(
    dateFilteredRequests.map((request) => {
      const id = String(request.patientId || "").trim();

      if (id && id !== "Not available") {
        return `ID:${id.toLowerCase()}`;
      }

      return `NAME:${request.patientName
        .trim()
        .toLowerCase()}`;
    })
  ).size;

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

  // Reset date filters to today
  const resetDateFilter = () => {
    const today = getLocalDate();

    setFromDate(today);
    setToDate(today);
    setSearch("");
    setStatusFilter("All");
  };

  // Update request status
  const updateStatus = (requestId, newStatus) => {
    const allowedStatuses = [
      "Pending",
      "Approved",
      "In Progress",
      "Completed",
      "Cancelled",
    ];

    if (!allowedStatuses.includes(newStatus)) return;

    setStatuses((previous) => {
      const updated = {
        ...previous,
        [requestId]: newStatus,
      };

      try {
        localStorage.setItem(
          STATUS_KEY,
          JSON.stringify(updated)
        );
      } catch (error) {
        console.error(
          "Unable to save radiology status:",
          error
        );
      }

      return updated;
    });
  };

  // Date range heading
  const selectedDateLabel = useMemo(() => {
    if (fromDate === toDate) {
      return formatDate(fromDate);
    }

    return `${formatDate(fromDate)} - ${formatDate(toDate)}`;
  }, [fromDate, toDate]);

  return (
    <div className="radiology-request-page">

      {/* HEADER */}
      <div className="radiology-request-heading">
        <div>
          <h1>Radiology Doctor Requests</h1>

          <p>
            View scan requests received from the Doctor Dashboard.
          </p>
        </div>
      </div>

      {/* STATISTICS */}
      <div className="radiology-request-stats">

        <div className="radiology-request-stat">
          <div className="radiology-stat-icon purple">
            <ClipboardList size={23} />
          </div>

          <div>
            <span>Total Requests</span>
            <h2>{totalCount}</h2>
          </div>
        </div>

        <div className="radiology-request-stat">
          <div className="radiology-stat-icon orange">
            <Clock size={23} />
          </div>

          <div>
            <span>Pending / In Progress</span>
            <h2>{pendingCount}</h2>
          </div>
        </div>

        <div className="radiology-request-stat">
          <div className="radiology-stat-icon green">
            <CheckCircle size={23} />
          </div>

          <div>
            <span>Completed</span>
            <h2>{completedCount}</h2>
          </div>
        </div>

        <div className="radiology-request-stat">
          <div className="radiology-stat-icon blue">
            <Users size={23} />
          </div>

          <div>
            <span>Patients</span>
            <h2>{patientCount}</h2>
          </div>
        </div>

      </div>

      {/* REQUEST TABLE */}
      <div className="radiology-request-card">

        <div className="radiology-request-toolbar">

          <div>
            <h2>Patient Radiology Requests</h2>

            <p>
              Requests from {selectedDateLabel}
            </p>
          </div>

          <div className="radiology-request-filters">

            {/* DATE FILTERS */}
            <div className="radiology-date-filter">

              <div className="radiology-date-field">
                <label htmlFor="radiology-from-date">
                  From Date
                </label>

                <input
                  id="radiology-from-date"
                  type="date"
                  value={fromDate}
                  max={toDate}
                  onChange={(event) =>
                    handleFromDateChange(event.target.value)
                  }
                />
              </div>

              <div className="radiology-date-field">
                <label htmlFor="radiology-to-date">
                  To Date
                </label>

                <input
                  id="radiology-to-date"
                  type="date"
                  value={toDate}
                  min={fromDate}
                  onChange={(event) =>
                    handleToDateChange(event.target.value)
                  }
                />
              </div>

              <button
                type="button"
                className="radiology-today-button"
                onClick={resetDateFilter}
              >
                Today
              </button>

            </div>

            {/* SEARCH */}
            <div className="radiology-request-search">
              <Search size={18} />

              <input
                type="text"
                placeholder="Search patient or scan..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
              />
            </div>

            {/* STATUS FILTER */}
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              aria-label="Filter by request status"
            >
              <option value="All">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>

          </div>
        </div>

        {/* FILTER RESULT COUNT */}
        <div className="radiology-result-count">
          Showing <strong>{filteredRequests.length}</strong> of{" "}
          <strong>{dateFilteredRequests.length}</strong> requests
        </div>

        {/* REQUEST TABLE */}
        <div className="radiology-request-table-scroll">

          <table className="radiology-request-table">

            <thead>
              <tr>
                <th>Patient Details</th>
                <th>Requested Scan</th>
                <th>Doctor</th>
                <th>Diagnosis</th>
                <th>Priority</th>
                <th>Request Date</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {filteredRequests.length > 0 ? (
                filteredRequests.map((request) => (
                  <tr key={request.requestId}>

                    <td>
                      <div className="radiology-patient-info">

                        <div className="radiology-patient-avatar">
                          <UserRound size={19} />
                        </div>

                        <div>
                          <strong>{request.patientName}</strong>

                          <small>
                            ID: {request.patientId}
                          </small>
                        </div>

                      </div>
                    </td>

                    <td>
                      <div className="radiology-scan-info">
                        <ScanLine size={17} />

                        <strong>{request.scanName}</strong>
                      </div>
                    </td>

                    <td>{request.doctorName}</td>

                    <td>{request.diagnosis}</td>

                    <td>{request.priority}</td>

                    <td>
                      <span className="radiology-request-date">
                        <CalendarDays size={14} />
                        {formatDate(request.requestDate)}
                      </span>
                    </td>

                    <td>
                      <select
                        className={`radiology-status-select ${request.status
                          .toLowerCase()
                          .replace(/\s+/g, "-")}`}
                        value={request.status}
                        onChange={(event) =>
                          updateStatus(
                            request.requestId,
                            event.target.value
                          )
                        }
                        aria-label={`Update status for ${request.patientName} - ${request.scanName}`}
                      >
                        <option value="Pending">Pending</option>
                        <option value="Approved">Approved</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </td>

                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="7"
                    className="radiology-request-empty"
                  >
                    <ScanLine size={35} />

                    <strong>
                      No radiology requests found
                    </strong>

                    <p>
                      No requests match the selected date range
                      and filters.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>

          </table>

        </div>
      </div>
    </div>
  );
}

export default DoctorRequest;
