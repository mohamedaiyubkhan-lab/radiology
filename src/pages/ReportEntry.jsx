
import React from "react";
import DataManager from "../components/DataManager";
import { CENTRE_KEY } from "../utils/storage";

/* --------------------------------------------------
   GET LOGGED-IN RADIOLOGIST NAME
-------------------------------------------------- */

const getRadiologistName = () => {
  const profileKeys = [
    "radiologistProfile",
    "radiologistDetails",
    "radiologist",
    "currentRadiologist",
    "currentUser",
    "loggedInUser",
    "userProfile",
    "userData",
    "user",
    "authUser",
    "loginUser",
  ];

  const nameFields = [
    "radiologistName",
    "fullName",
    "name",
    "displayName",
    "username",
    "userName",
  ];

  const findName = (data, radiologistKey = false, depth = 0) => {
    if (!data || typeof data !== "object" || depth > 5) {
      return "";
    }

    if (Array.isArray(data)) {
      for (const item of data) {
        const result = findName(item, radiologistKey, depth + 1);
        if (result) return result;
      }
      return "";
    }

    const role = String(
      data.role ||
      data.userRole ||
      data.userType ||
      data.designation ||
      data.department ||
      data.profession ||
      ""
    ).toLowerCase();

    const isRadiologist =
      radiologistKey ||
      role.includes("radiologist") ||
      role.includes("radiology") ||
      data.isRadiologist === true;

    if (isRadiologist) {
      for (const field of nameFields) {
        const value = data[field];

        if (typeof value === "string" && value.trim()) {
          return value.trim();
        }
      }

      const firstName = data.firstName || data.firstname || "";
      const lastName = data.lastName || data.lastname || "";
      const fullName = `${firstName} ${lastName}`.trim();

      if (fullName) return fullName;
    }

    const nestedKeys = [
      "user",
      "profile",
      "data",
      "details",
      "employee",
      "loggedInUser",
      "currentUser",
      "userDetails",
      "userData",
    ];

    for (const key of nestedKeys) {
      if (data[key] && typeof data[key] === "object") {
        const result = findName(
          data[key],
          radiologistKey,
          depth + 1
        );

        if (result) return result;
      }
    }

    return "";
  };

  if (typeof window === "undefined") return "";

  const storageSources = [
    window.localStorage,
    window.sessionStorage,
  ];

  for (const storage of storageSources) {
    for (const key of profileKeys) {
      try {
        const raw = storage.getItem(key);
        if (!raw) continue;

        let parsed;

        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = raw;
        }

        const name = findName(
          parsed,
          key.toLowerCase().includes("radiologist")
        );

        if (name) return name;

        if (
          key.toLowerCase().includes("radiologist") &&
          typeof parsed === "string" &&
          parsed.trim()
        ) {
          return parsed.trim();
        }
      } catch (error) {
        console.warn("Unable to read radiologist profile:", error);
      }
    }
  }

  return "";
};

/* --------------------------------------------------
   REPORT ENTRY PAGE
-------------------------------------------------- */

function ReportCentre() {
  const radiologistName = getRadiologistName();

  const fields = [
    {
      name: "reportId",
      label: "Report ID",
      type: "text",
      readOnly: true,
    },

    // Select a patient and radiology request.
    {
      name: "patientName",
      label: "Patient Name / Radiology Request",
      type: "patient-select",
      required: false,
    },

    // Manual Patient ID or automatic selection.
    {
      name: "patientId",
      label: "Patient ID",
      type: "patient-id",
      required: true,
      placeholder: "Enter Patient ID or select a request above",
    },

    {
      name: "scanName",
      label: "Scan Name",
      type: "text",
      required: true,
      readOnly: true,
    },

    {
      name: "doctorName",
      label: "Doctor Name",
      type: "text",
      required: true,
      readOnly: true,
    },

    {
      name: "radiologistName",
      label: "Radiologist",
      type: "text",
      required: true,
      readOnly: false,
      defaultValue: radiologistName,
    },

    // Radiology report details.
    {
      name: "findings",
      label: "Findings",
      type: "textarea",
      rows: 5,
      placeholder: "Enter detailed radiological findings...",
      required: true,
    },

    {
      name: "impression",
      label: "Impression",
      type: "textarea",
      rows: 4,
      placeholder: "Enter the radiological impression...",
      required: true,
    },

    {
      name: "radiologistRemarks",
      label: "Radiologist Remarks",
      type: "textarea",
      rows: 4,
      placeholder: "Enter radiologist remarks...",
    },

    {
      name: "additionalRemarks",
      label: "Additional Remarks",
      type: "textarea",
      rows: 4,
      placeholder: "Enter additional remarks...",
    },

    {
      name: "reportDate",
      label: "Report Date",
      type: "date",
      required: true,
    },

    {
      name: "status",
      label: "Status",
      type: "select",
      options: [
        "Pending",
        "Under Review",
        "Completed",
        "Delivered",
      ],
      defaultValue: "Pending",
      required: true,
    },
  ];

  return (
    <DataManager
      title="Radiology Report Entry"
      description="View patient radiology requests and manage detailed radiology reports."
      storageKey={CENTRE_KEY}
      fields={fields}
      idPrefix="CENTRE"
    />
  );
}

export default ReportCentre;
