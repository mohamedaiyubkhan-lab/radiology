
import React, { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  ClipboardList,
  CalendarDays,
  RotateCcw,
} from "lucide-react";

import { getData, saveData, REQUEST_KEY } from "../utils/storage";
import "../pages/DataManager.css";

const PATIENT_KEY = "hospitalPatients";
const DOCTOR_RECORDS_KEY = "doctorMedicalRecords";
const REPORT_CENTRE_KEY = "radiologyReportCentre";

/* -------------------- SAFE STORAGE -------------------- */

const readStorage = (key, fallback = []) => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (error) {
    console.error(`Unable to read ${key}:`, error);
    return fallback;
  }
};

const getArrayData = (key) => {
  try {
    const data = getData(key);
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error(`Unable to load ${key}:`, error);
    return [];
  }
};

const normalizePatientId = (value) =>
  String(value ?? "").trim().toLowerCase();

/* -------------------- DATE HELPERS -------------------- */

const getLocalDateString = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const normalizeDate = (value) => {
  if (!value) return "";

  const input = String(value).trim();

  if (!input) return "";

  // ISO date: YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
  const isoMatch = input.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
  const localMatch = input.match(
    /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/
  );

  if (localMatch) {
    const day = Number(localMatch[1]);
    const month = Number(localMatch[2]);
    const year = Number(localMatch[3]);

    if (
      day >= 1 &&
      day <= 31 &&
      month >= 1 &&
      month <= 12
    ) {
      return `${year}-${String(month).padStart(2, "0")}-${String(
        day
      ).padStart(2, "0")}`;
    }
  }

  const parsed = new Date(input);

  if (Number.isNaN(parsed.getTime())) return "";

  return getLocalDateString(parsed);
};

const getReportDate = (record) =>
  normalizeDate(
    record?.reportDate ??
    record?.createdAt ??
    record?.updatedAt ??
    ""
  );

/* -------------------- RADIOLOGIST PROFILE -------------------- */

const nameFields = [
  "radiologistName",
  "fullName",
  "displayName",
  "name",
  "userName",
  "username",
];

const roleFields = [
  "role",
  "userRole",
  "userType",
  "designation",
  "department",
  "profession",
  "type",
];

const getObjectName = (user) => {
  if (!user || typeof user !== "object") return "";

  for (const key of nameFields) {
    const value = user[key];

    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return `${user.firstName || user.firstname || ""} ${user.lastName || user.lastname || ""
    }`.trim();
};

const getObjectRole = (user) => {
  if (!user || typeof user !== "object") return "";

  return roleFields
    .map((key) => user[key])
    .filter((value) => typeof value === "string")
    .join(" ")
    .toLowerCase();
};

const findRadiologistInObject = (value, depth = 0) => {
  if (!value || depth > 5) return "";

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findRadiologistInObject(item, depth + 1);
      if (found) return found;
    }
    return "";
  }

  if (typeof value !== "object") return "";

  const role = getObjectRole(value);
  const name = getObjectName(value);

  if (
    name &&
    (
      role.includes("radiolog") ||
      value.isRadiologist === true ||
      value.isLoggedInRadiologist === true
    )
  ) {
    return name;
  }

  const nestedKeys = [
    "user",
    "currentUser",
    "loggedInUser",
    "profile",
    "userDetails",
    "userData",
    "account",
    "data",
    "currentUserData",
  ];

  for (const key of nestedKeys) {
    if (value[key] && typeof value[key] === "object") {
      const found = findRadiologistInObject(
        value[key],
        depth + 1
      );

      if (found) return found;
    }
  }

  return "";
};

const getCurrentRadiologistName = () => {
  const preferredKeys = [
    "currentUser",
    "loggedInUser",
    "currentUserData",
    "user",
    "userInfo",
    "userData",
    "authUser",
    "auth",
    "session",
    "loginUser",
    "loggedInUserData",
    "radiologist",
    "radiologistData",
    "radiologistProfile",
    "currentRadiologist",
  ];

  const storageSources = [localStorage, sessionStorage];

  for (const storage of storageSources) {
    for (const key of preferredKeys) {
      try {
        const raw = storage.getItem(key);
        if (!raw) continue;

        const parsed = JSON.parse(raw);
        const name = findRadiologistInObject(parsed);

        if (name) return name;

        if (
          key.toLowerCase().includes("radiologist") &&
          typeof parsed === "string" &&
          parsed.trim()
        ) {
          return parsed.trim();
        }
      } catch {
        // Continue.
      }
    }
  }

  for (const storage of storageSources) {
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (!key) continue;

      const normalizedKey = key.toLowerCase();

      const relevant =
        normalizedKey.includes("user") ||
        normalizedKey.includes("login") ||
        normalizedKey.includes("auth") ||
        normalizedKey.includes("session") ||
        normalizedKey.includes("profile") ||
        normalizedKey.includes("radiologist");

      if (!relevant) continue;

      try {
        const raw = storage.getItem(key);
        if (!raw) continue;

        const parsed = JSON.parse(raw);
        const name = findRadiologistInObject(parsed);

        if (name) return name;

        if (
          normalizedKey.includes("radiologist") &&
          typeof parsed === "string" &&
          parsed.trim()
        ) {
          return parsed.trim();
        }
      } catch {
        // Ignore invalid storage values.
      }
    }
  }

  return "";
};

/* -------------------- PATIENT HELPERS -------------------- */

const getPatientId = (patient) =>
  String(
    patient?.patientId ??
    patient?.patientID ??
    patient?.patient_id ??
    patient?.id ??
    ""
  ).trim();

const getPatientName = (patient) =>
  String(
    patient?.name ??
    patient?.patientName ??
    patient?.patient_name ??
    patient?.patientDetails?.name ??
    patient?.patientInfo?.name ??
    patient?.personalDetails?.name ??
    ""
  ).trim();

const getAge = (patient) =>
  patient?.age ??
  patient?.patientAge ??
  patient?.patient_age ??
  patient?.patientDetails?.age ??
  "";

const getGender = (patient) =>
  patient?.gender ??
  patient?.sex ??
  patient?.patientDetails?.gender ??
  "";

const getRequestId = (request) =>
  String(request?.requestId ?? request?.id ?? "").trim();

const getRequestPatientId = (request) =>
  String(
    request?.patientId ??
    request?.patientID ??
    request?.patient_id ??
    request?.patientDetails?.patientId ??
    request?.patientInfo?.patientId ??
    ""
  ).trim();

const getDoctorName = (request) =>
  request?.doctorName ??
  request?.doctor ??
  request?.physicianName ??
  "";

const getScanName = (scan) => {
  if (typeof scan === "string") return scan.trim();

  if (!scan || typeof scan !== "object") return "";

  return String(
    scan.scanName ??
    scan.testName ??
    scan.name ??
    scan.test ??
    scan.scanType ??
    ""
  ).trim();
};

const getScansArray = (record) => {
  let scans = record?.radiologyRequests ?? [];

  if (typeof scans === "string") {
    scans = scans
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return Array.isArray(scans) ? scans : [];
};

/* -------------------- GET RADIOLOGY REQUESTS -------------------- */

function getAllRadiologyDoctorRequests() {
  const manualRequests = getArrayData(REQUEST_KEY);
  const medicalRecords = getArrayData(DOCTOR_RECORDS_KEY);

  const incomingRequests = medicalRecords.flatMap(
    (record, recordIndex) => {
      const scans = getScansArray(record);

      return scans
        .map((scan, scanIndex) => {
          const scanName = getScanName(scan);

          if (!scanName) return null;

          const requestId =
            `DOC-RAD-${record.id ?? recordIndex}-${scanIndex}`;

          return {
            id: requestId,
            requestId,

            patientId:
              record.patientId ??
              record.patientID ??
              record.patient_id ??
              record.patientDetails?.patientId ??
              record.patientInfo?.patientId ??
              "",

            patientName:
              record.patientName ??
              record.patient_name ??
              record.patientDetails?.name ??
              record.patientInfo?.name ??
              "",

            age: record.age ?? record.patientAge ?? "",
            gender: record.gender ?? "",

            doctorName: getDoctorName(record),

            scanType:
              typeof scan === "object"
                ? scan.scanType ?? ""
                : "",

            scanName,
            department: "Radiology",

            status:
              typeof scan === "object"
                ? scan.resultStatus ??
                scan.reportStatus ??
                scan.status ??
                "Pending"
                : "Pending",

            resultStatus:
              typeof scan === "object"
                ? scan.resultStatus ??
                scan.reportStatus ??
                scan.status ??
                "Pending"
                : "Pending",
          };
        })
        .filter(Boolean);
    }
  );

  const uniqueRequests = new Map();

  [...incomingRequests, ...manualRequests].forEach(
    (request) => {
      const requestId = getRequestId(request);

      if (requestId) {
        uniqueRequests.set(requestId, request);
      }
    }
  );

  return Array.from(uniqueRequests.values());
}

/* -------------------- DOCTOR RECORD SYNCHRONIZATION -------------------- */

function updateDoctorRadiologyResult(report) {
  try {
    const medicalRecords = readStorage(
      DOCTOR_RECORDS_KEY,
      []
    );

    if (!Array.isArray(medicalRecords)) return false;

    let wasUpdated = false;
    const now = new Date().toISOString();

    const radiologyReport = {
      reportId: report.reportId || "",
      requestId: report.requestId || "",

      patientId: report.patientId || "",
      patientName: report.patientName || "",

      scanName: report.scanName || "",
      doctorName: report.doctorName || "",

      radiologistName:
        report.radiologistName ||
        report.radiologist ||
        "",

      radiologist:
        report.radiologistName ||
        report.radiologist ||
        "",

      findings: report.findings || report.finding || "",
      finding: report.findings || report.finding || "",

      impression: report.impression || "",

      radiologistRemarks: report.radiologistRemarks || "",
      additionalRemarks: report.additionalRemarks || "",

      reportDate: report.reportDate || "",

      status: report.status || "Pending",
      reportStatus: report.status || "Pending",
      resultStatus: report.status || "Pending",

      updatedAt: now,
    };

    const updatedRecords = medicalRecords.map(
      (record, recordIndex) => {
        const scans = getScansArray(record);

        const updatedScans = scans.map((scan, scanIndex) => {
          const requestId =
            `DOC-RAD-${record.id ?? recordIndex}-${scanIndex}`;

          if (requestId !== report.requestId) {
            return scan;
          }

          wasUpdated = true;

          const scanData =
            typeof scan === "string"
              ? { scanName: scan.trim() }
              : { ...scan };

          return {
            ...scanData,
            ...radiologyReport,

            radiologyReport: { ...radiologyReport },
            report: { ...radiologyReport },

            reportUpdatedAt: now,
            resultUpdatedAt: now,
          };
        });

        return {
          ...record,
          radiologyRequests: updatedScans,
        };
      }
    );

    if (wasUpdated) {
      localStorage.setItem(
        DOCTOR_RECORDS_KEY,
        JSON.stringify(updatedRecords)
      );

      [
        "doctor-data-updated",
        "radiology-data-updated",
        "radiology-results-updated",
        "hospital-data-updated",
      ].forEach((eventName) => {
        window.dispatchEvent(new Event(eventName));
      });

      console.log(
        "Radiology report synchronized:",
        radiologyReport
      );
    } else {
      console.warn(
        "No matching Doctor Radiology request found:",
        report.requestId
      );
    }

    return wasUpdated;
  } catch (error) {
    console.error(
      "Unable to update Doctor Radiology Result:",
      error
    );

    return false;
  }
}

/* -------------------- DATA MANAGER -------------------- */

export default function DataManager({
  title,
  description,
  storageKey,
  fields = [],
  idPrefix = "REC",
}) {
  const today = getLocalDateString();

  const [records, setRecords] = useState(() =>
    getArrayData(storageKey)
  );

  const [patients, setPatients] = useState(() =>
    getArrayData(PATIENT_KEY)
  );

  const [doctorRequests, setDoctorRequests] = useState(
    () => getAllRadiologyDoctorRequests()
  );

  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({});
  const [error, setError] = useState("");

  // Date filters apply only to Radiology Report Centre.
  const isReportCentre = storageKey === REPORT_CENTRE_KEY;

  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);

  /* -------------------- REFRESH DATA -------------------- */

  const refreshData = () => {
    setRecords(getArrayData(storageKey));
    setPatients(getArrayData(PATIENT_KEY));
    setDoctorRequests(getAllRadiologyDoctorRequests());
  };

  useEffect(() => {
    refreshData();

    const handleUpdate = () => refreshData();

    const events = [
      "storage",
      "radiology-data-updated",
      "doctor-data-updated",
      "patient-data-updated",
      "patients-updated",
      "hospital-data-updated",
      "appointments-updated",
      "focus",
    ];

    events.forEach((eventName) => {
      window.addEventListener(eventName, handleUpdate);
    });

    return () => {
      events.forEach((eventName) => {
        window.removeEventListener(eventName, handleUpdate);
      });
    };
  }, [storageKey]);

  /* -------------------- PATIENT OPTIONS -------------------- */

  const patientOptions = useMemo(() => {
    const result = [];

    doctorRequests.forEach((request) => {
      const requestId = getRequestId(request);

      if (!requestId) return;

      const requestPatientId = getRequestPatientId(request);

      const registeredPatient = patients.find(
        (patient) =>
          normalizePatientId(getPatientId(patient)) ===
          normalizePatientId(requestPatientId)
      );

      const patientName = registeredPatient
        ? getPatientName(registeredPatient)
        : getPatientName(request);

      if (!patientName) return;

      const option = {
        requestId,
        patientId:
          requestPatientId ||
          getPatientId(registeredPatient),
        patientName,

        age: registeredPatient
          ? getAge(registeredPatient)
          : request.age ?? "",

        gender: registeredPatient
          ? getGender(registeredPatient)
          : request.gender ?? "",

        doctorName: getDoctorName(request),
        scanType: request.scanType || "",
        scanName: request.scanName || "",
        department: "Radiology",
      };

      if (
        !result.some(
          (item) => item.requestId === option.requestId
        )
      ) {
        result.push(option);
      }
    });

    return result;
  }, [doctorRequests, patients]);

  /* -------------------- PATIENT LOOKUP -------------------- */

  const findRegisteredPatient = (patientId) => {
    const normalizedId = normalizePatientId(patientId);

    if (!normalizedId) return null;

    return (
      patients.find(
        (patient) =>
          normalizePatientId(getPatientId(patient)) ===
          normalizedId
      ) || null
    );
  };

  /* -------------------- OPEN ADD -------------------- */

  const openAdd = () => {
    const initialForm = {};

    fields.forEach((field) => {
      initialForm[field.name] = field.defaultValue ?? "";
    });

    if (fields.some((field) => field.name === "reportId")) {
      initialForm.reportId = `${idPrefix}-${Date.now()}`;
    }

    if (fields.some((field) => field.name === "entryId")) {
      initialForm.entryId = `${idPrefix}-${Date.now()}`;
    }

    if (
      fields.some(
        (field) => field.name === "radiologistName"
      )
    ) {
      initialForm.radiologistName =
        getCurrentRadiologistName();
    }

    if (fields.some((field) => field.name === "reportDate")) {
      initialForm.reportDate = today;
    }

    setForm(initialForm);
    setEditingId(null);
    setError("");
    setShowModal(true);
  };

  /* -------------------- OPEN EDIT -------------------- */

  const openEdit = (record) => {
    setForm({
      ...record,
      radiologistName:
        record.radiologistName ??
        record.radiologist ??
        "",
    });

    setEditingId(record.id);
    setError("");
    setShowModal(true);
  };

  /* -------------------- SELECT REQUEST -------------------- */

  const handlePatientSelect = (event) => {
    const requestId = event.target.value;

    const selected = patientOptions.find(
      (item) => item.requestId === requestId
    );

    if (!selected) {
      setForm((previous) => ({
        ...previous,
        requestId: "",
        doctorName: "",
        scanType: "",
        scanName: "",
      }));

      return;
    }

    const registeredPatient = findRegisteredPatient(
      selected.patientId
    );

    setForm((previous) => ({
      ...previous,

      requestId: selected.requestId,

      patientId:
        getPatientId(registeredPatient) ||
        selected.patientId,

      patientName:
        getPatientName(registeredPatient) ||
        selected.patientName,

      age:
        getAge(registeredPatient) ||
        selected.age,

      gender:
        getGender(registeredPatient) ||
        selected.gender,

      doctorName: selected.doctorName,
      scanType: selected.scanType,
      scanName: selected.scanName,

      department: "Radiology",

      radiologistName:
        previous.radiologistName ||
        getCurrentRadiologistName(),
    }));
  };

  /* -------------------- MANUAL PATIENT ID ENTRY -------------------- */

  const handlePatientIdChange = (event) => {
    const enteredPatientId = event.target.value;
    const normalizedId = normalizePatientId(enteredPatientId);

    if (!normalizedId) {
      setForm((previous) => ({
        ...previous,
        patientId: "",
        patientName: "",
        age: "",
        gender: "",
        requestId: "",
        doctorName: "",
        scanType: "",
        scanName: "",
        department: "Radiology",
      }));

      return;
    }

    const patient = findRegisteredPatient(enteredPatientId);

    if (!patient) {
      setForm((previous) => ({
        ...previous,
        patientId: enteredPatientId,
        patientName: "",
        age: "",
        gender: "",
        requestId: "",
        doctorName: "",
        scanType: "",
        scanName: "",
        department: "Radiology",
      }));

      return;
    }

    const registeredPatientId = getPatientId(patient);

    const matchingRequests = patientOptions.filter(
      (request) =>
        normalizePatientId(request.patientId) ===
        normalizePatientId(registeredPatientId)
    );

    const selectedRequest =
      matchingRequests.length === 1
        ? matchingRequests[0]
        : null;

    setForm((previous) => ({
      ...previous,

      patientId: registeredPatientId,
      patientName: getPatientName(patient),
      age: getAge(patient),
      gender: getGender(patient),

      requestId: selectedRequest?.requestId || "",
      doctorName: selectedRequest?.doctorName || "",
      scanType: selectedRequest?.scanType || "",
      scanName: selectedRequest?.scanName || "",

      department: "Radiology",

      radiologistName:
        previous.radiologistName ||
        getCurrentRadiologistName(),
    }));
  };

  /* -------------------- OTHER FORM FIELDS -------------------- */

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  /* -------------------- REQUEST DROPDOWN VALUE -------------------- */

  const getPatientRequestValue = (record) => {
    return (
      patientOptions.find(
        (item) => item.requestId === record.requestId
      )?.requestId || ""
    );
  };

  /* -------------------- SAVE / UPDATE -------------------- */

  const handleSubmit = (event) => {
    event.preventDefault();
    setError("");

    const finalForm = { ...form };

    if (
      fields.some(
        (field) => field.name === "radiologistName"
      )
    ) {
      finalForm.radiologistName = String(
        finalForm.radiologistName ||
        getCurrentRadiologistName() ||
        ""
      ).trim();
    }

    for (const field of fields) {
      if (
        field.required &&
        field.type !== "patient-select" &&
        !String(finalForm[field.name] ?? "").trim()
      ) {
        setError(`Please enter ${field.label}.`);
        return;
      }
    }

    if (isReportCentre) {
      const enteredPatientId = normalizePatientId(
        finalForm.patientId
      );

      const registeredPatient =
        findRegisteredPatient(finalForm.patientId);

      if (!enteredPatientId) {
        setError("Please enter Patient ID.");
        return;
      }

      if (!registeredPatient) {
        setError(
          "Patient ID not found. Enter a registered Patient ID."
        );
        return;
      }

      const matchingRequest = patientOptions.find(
        (request) =>
          request.requestId === finalForm.requestId &&
          normalizePatientId(request.patientId) ===
          enteredPatientId
      );

      if (!matchingRequest) {
        setError(
          "Please select a valid Doctor Radiology Request for this patient."
        );
        return;
      }

      finalForm.patientId = getPatientId(registeredPatient);
      finalForm.patientName = getPatientName(registeredPatient);
      finalForm.age = getAge(registeredPatient);
      finalForm.gender = getGender(registeredPatient);

      finalForm.doctorName = matchingRequest.doctorName;
      finalForm.scanName = matchingRequest.scanName;
      finalForm.scanType = matchingRequest.scanType;
      finalForm.department = "Radiology";
    }

    const now = new Date().toISOString();

    const record = {
      ...finalForm,
      id: editingId || `${idPrefix}-${Date.now()}`,
      requestId: finalForm.requestId || "",
      updatedAt: now,
    };

    let updatedRecords;

    if (editingId) {
      updatedRecords = records.map((item) =>
        item.id === editingId
          ? {
            ...item,
            ...record,
            createdAt: item.createdAt || now,
          }
          : item
      );
    } else {
      updatedRecords = [
        {
          ...record,
          createdAt: now,
        },
        ...records,
      ];
    }

    const saved = saveData(storageKey, updatedRecords);

    if (saved === false) {
      setError("Unable to save the report. Please try again.");
      return;
    }

    if (isReportCentre && record.requestId) {
      const synced = updateDoctorRadiologyResult(record);

      if (!synced) {
        console.warn(
          "Report saved, but Doctor Radiology Request was not synchronized:",
          record.requestId
        );
      }
    }

    setRecords(updatedRecords);
    setShowModal(false);
    setForm({});
    setEditingId(null);

    [
      "radiology-data-updated",
      "hospital-data-updated",
    ].forEach((eventName) => {
      window.dispatchEvent(new Event(eventName));
    });
  };

  /* -------------------- DELETE -------------------- */

  const handleDelete = (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this record?"
    );

    if (!confirmed) return;

    const updatedRecords = records.filter(
      (item) => item.id !== id
    );

    const saved = saveData(storageKey, updatedRecords);

    if (saved === false) {
      window.alert("Unable to delete this record.");
      return;
    }

    setRecords(updatedRecords);

    [
      "radiology-data-updated",
      "hospital-data-updated",
    ].forEach((eventName) => {
      window.dispatchEvent(new Event(eventName));
    });
  };

  /* -------------------- DATE FILTER -------------------- */

  const handleTodayReset = () => {
    const currentDate = getLocalDateString();

    setFromDate(currentDate);
    setToDate(currentDate);
    setSearch("");
  };

  const dateFilteredRecords = useMemo(() => {
    if (!isReportCentre) return records;

    return records.filter((record) => {
      const reportDate = getReportDate(record);

      if (!reportDate) return false;

      if (fromDate && reportDate < fromDate) return false;
      if (toDate && reportDate > toDate) return false;

      return true;
    });
  }, [records, isReportCentre, fromDate, toDate]);

  /* -------------------- SEARCH FILTER -------------------- */

  const filteredRecords = useMemo(() => {
    const query = search.toLowerCase().trim();

    if (!query) return dateFilteredRecords;

    return dateFilteredRecords.filter((record) =>
      [
        record.patientName,
        record.patientId,
        record.doctorName,
        record.scanName,
        record.reportId,
        record.radiologistName,
        record.status,
      ].some((value) =>
        String(value ?? "").toLowerCase().includes(query)
      )
    );
  }, [dateFilteredRecords, search]);

  /* -------------------- FIELD RENDERER -------------------- */

  const renderField = (field) => {
    if (field.type === "patient-select") {
      const availableRequests = patientOptions.filter(
        (patient) =>
          !form.patientId ||
          normalizePatientId(patient.patientId) ===
          normalizePatientId(form.patientId)
      );

      return (
        <select
          name={field.name}
          value={getPatientRequestValue(form)}
          onChange={handlePatientSelect}
          required={field.required}
        >
          <option value="">
            Select Patient / Radiology Request
          </option>

          {availableRequests.map((patient) => (
            <option
              key={patient.requestId}
              value={patient.requestId}
            >
              {patient.patientName}
              {patient.patientId
                ? ` - ${patient.patientId}`
                : ""}
              {patient.scanName
                ? ` - ${patient.scanName}`
                : ""}
            </option>
          ))}
        </select>
      );
    }

    if (field.type === "patient-id") {
      return (
        <>
          <input
            type="text"
            name={field.name}
            value={form[field.name] ?? ""}
            onChange={handlePatientIdChange}
            required={field.required}
            placeholder="Enter Patient ID"
            list="radiology-patient-id-list"
            autoComplete="off"
          />

          <datalist id="radiology-patient-id-list">
            {patients.map((patient, index) => (
              <option
                key={`${getPatientId(patient)}-${index}`}
                value={getPatientId(patient)}
              >
                {getPatientName(patient)}
              </option>
            ))}
          </datalist>
        </>
      );
    }

    if (field.type === "select") {
      return (
        <select
          name={field.name}
          value={form[field.name] ?? field.defaultValue ?? ""}
          onChange={handleChange}
          required={field.required}
        >
          <option value="">
            Select {field.label}
          </option>

          {(field.options || []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    }

    if (field.type === "textarea") {
      return (
        <textarea
          name={field.name}
          value={form[field.name] ?? ""}
          onChange={handleChange}
          required={field.required}
          placeholder={`Enter ${field.label}`}
          rows={4}
          readOnly={field.readOnly}
        />
      );
    }

    return (
      <input
        type={field.type || "text"}
        name={field.name}
        value={form[field.name] ?? ""}
        onChange={handleChange}
        required={field.required}
        readOnly={field.readOnly}
        placeholder={`Enter ${field.label}`}
      />
    );
  };

  /* -------------------- UI -------------------- */

  return (
    <div className="data-manager">
      <div className="data-manager-header">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>

        <button
          type="button"
          className="primary-btn"
          onClick={openAdd}
        >
          <Plus size={18} />
          Add New
        </button>
      </div>

      <div className="data-manager-toolbar">
        <div className="search-box">
          <Search size={18} />

          <input
            type="text"
            placeholder="Search records..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {isReportCentre && (
          <div className="report-date-filters">
            <div className="report-date-field">
              <CalendarDays size={17} />
              <label htmlFor="report-from-date">From</label>
              <input
                id="report-from-date"
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(event) =>
                  setFromDate(event.target.value)
                }
              />
            </div>

            <div className="report-date-field">
              <CalendarDays size={17} />
              <label htmlFor="report-to-date">To</label>
              <input
                id="report-to-date"
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(event) =>
                  setToDate(event.target.value)
                }
              />
            </div>

            <button
              type="button"
              className="date-reset-btn"
              onClick={handleTodayReset}
            >
              <RotateCcw size={15} />
              Today
            </button>
          </div>
        )}
      </div>

      {isReportCentre && (
        <div className="report-date-summary">
          <span>
            Showing reports from{" "}
            <strong>{fromDate || "All dates"}</strong>
            {" "}to{" "}
            <strong>{toDate || "All dates"}</strong>
          </span>

          <span>
            Reports: <strong>{filteredRecords.length}</strong>
          </span>
        </div>
      )}

      <div className="data-manager-table-wrapper">
        <table className="data-manager-table">
          <thead>
            <tr>
              {fields.map((field) => (
                <th key={field.name}>{field.label}</th>
              ))}
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {filteredRecords.length === 0 ? (
              <tr>
                <td
                  colSpan={fields.length + 1}
                  className="empty-state"
                >
                  <ClipboardList size={30} />
                  <p>
                    {isReportCentre
                      ? "No reports found for the selected date range."
                      : "No records found."}
                  </p>
                </td>
              </tr>
            ) : (
              filteredRecords.map((record) => (
                <tr key={record.id}>
                  {fields.map((field) => (
                    <td key={field.name}>
                      {field.name === "finding"
                        ? String(
                          record[field.name] ?? ""
                        ).slice(0, 50)
                        : record[field.name] ?? "-"}
                    </td>
                  ))}

                  <td>
                    <div className="action-buttons">
                      <button
                        type="button"
                        onClick={() => openEdit(record)}
                        title="Edit"
                      >
                        <Pencil size={16} />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(record.id)}
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="data-manager-modal">
            <div className="modal-header">
              <h3>
                {editingId ? "Edit Record" : "Add New Record"}
              </h3>

              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="close-btn"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="form-grid">
                {fields.map((field) => (
                  <div
                    className="form-group"
                    key={field.name}
                  >
                    <label>
                      {field.label}
                      {field.required ? " *" : ""}
                    </label>

                    {renderField(field)}
                  </div>
                ))}
              </div>

              {isReportCentre && form.patientId && (
                <p className="form-hint">
                  {findRegisteredPatient(form.patientId)
                    ? `Patient found: ${form.patientName ||
                    getPatientName(
                      findRegisteredPatient(form.patientId)
                    )
                    }`
                    : "Patient ID not found in registered patients."}
                </p>
              )}

              {error && (
                <p className="form-error">{error}</p>
              )}

              {patientOptions.length === 0 && isReportCentre && (
                <p className="form-error">
                  No Radiology requests found. Create a Doctor
                  Radiology Request first.
                </p>
              )}

              <div className="modal-footer">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setShowModal(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-btn"
                  disabled={
                    isReportCentre &&
                    patientOptions.length === 0
                  }
                >
                  {editingId ? "Update Report" : "Save Report"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
