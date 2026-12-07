import { fakerEN_IN as faker } from "@faker-js/faker";

/** Random-but-valid answers for each seeded form. Every result is re-validated by the form engine. */

const iso = (d: Date) => d.toISOString().slice(0, 10);
const daysBefore = (base: Date, min: number, max: number) => new Date(base.getTime() - faker.number.int({ min, max }) * 86400000);
const round = (n: number, step = 500) => Math.round(n / step) * step;

const STATES = ["MH", "KA", "DL", "TN", "GJ", "RJ", "UP", "WB", "TS", "KL"];

export function vehicleData(submittedAt: Date, version: 1 | 2, forced?: { incidentType?: string; amountScale?: number }) {
  const incidentType = forced?.incidentType ?? faker.helpers.weightedArrayElement([
    { weight: 5, value: "collision" },
    { weight: 2, value: "theft" },
    { weight: 1, value: "fire" },
    { weight: 1, value: "flood" },
    { weight: 1, value: "vandalism" },
  ]);
  const fir = ["theft", "vandalism"].includes(incidentType) || faker.datatype.boolean(0.3);
  const injuries = incidentType === "collision" && faker.datatype.boolean(0.35);
  const scale = forced?.amountScale ?? 1;
  const data: Record<string, unknown> = {
    incident_date: iso(daysBefore(submittedAt, 1, 20)),
    incident_type: incidentType,
    incident_location: `${faker.location.street()}, ${faker.location.city()}`,
    description: `${faker.helpers.arrayElement(["While driving to work", "Parked outside my residence", "On the highway at night", "During heavy rain"])}, ${faker.lorem.sentence(10)}`,
    police_report_filed: fir ? "yes" : "no",
    registration_number: `${faker.helpers.arrayElement(STATES)}${faker.number.int({ min: 1, max: 40 })}${faker.string.alpha({ length: 2, casing: "upper" })}${faker.number.int({ min: 1000, max: 9999 })}`,
    vehicle_make: faker.helpers.arrayElement(["Maruti Swift", "Hyundai Creta", "Tata Nexon", "Honda City", "Mahindra XUV700", "Kia Seltos", "Toyota Innova"]),
    vehicle_year: faker.number.int({ min: 2008, max: 2025 }),
    vehicle_drivable: faker.datatype.boolean(),
    repair_estimate: round(faker.number.int({ min: 15000, max: incidentType === "theft" ? 600000 : 320000 }) * scale),
    towing_cost: faker.datatype.boolean(0.4) ? round(faker.number.int({ min: 1000, max: 8000 }), 100) : 0,
    declaration: true,
  };
  if (fir) data.fir_number = `FIR/${faker.number.int({ min: 100, max: 9999 })}/${submittedAt.getFullYear()}`;
  if (incidentType === "collision") {
    data.injuries_involved = injuries ? "yes" : "no";
    if (injuries) {
      data.injured_persons = Array.from({ length: faker.number.int({ min: 1, max: 2 }) }, () => ({
        person_name: faker.person.fullName(),
        injury_severity: faker.helpers.arrayElement(["minor", "major"]),
        hospital_bill: round(faker.number.int({ min: 5000, max: 90000 })),
      }));
    }
    if (version === 2) {
      data.third_party_involved = faker.datatype.boolean() ? "yes" : "no";
      if (data.third_party_involved === "yes") data.third_party_insurer = faker.company.name();
    }
  }
  return data;
}

export function propertyData(submittedAt: Date, forced?: { tenantStructural?: boolean }) {
  const cause = faker.helpers.arrayElement(["fire", "flood", "burglary", "storm", "earthquake"]);
  const structural = forced?.tenantStructural ? true : faker.datatype.boolean(0.35);
  const data: Record<string, unknown> = {
    incident_date: iso(daysBefore(submittedAt, 1, 25)),
    cause,
    property_address: `${faker.location.buildingNumber()}, ${faker.location.street()}, ${faker.location.city()} ${faker.location.zipCode()}`,
    occupancy: forced?.tenantStructural ? "tenant" : faker.helpers.weightedArrayElement([{ weight: 3, value: "owner" }, { weight: 1, value: "tenant" }]),
    damaged_items: Array.from({ length: faker.number.int({ min: 1, max: 4 }) }, () => ({
      item_name: faker.helpers.arrayElement(["Television", "Sofa set", "Refrigerator", "Laptop", "Gold necklace", "Dining table", "Washing machine", "Wardrobe"]),
      category: faker.helpers.arrayElement(["electronics", "furniture", "jewellery", "other"]),
      estimated_value: round(faker.number.int({ min: 8000, max: 160000 })),
    })),
    structural_damage: structural ? "yes" : "no",
    declaration: true,
  };
  if (cause === "fire") data.fire_brigade_report = `FB-${faker.number.int({ min: 1000, max: 99999 })}`;
  if (structural) data.structural_estimate = round(faker.number.int({ min: 50000, max: 700000 }));
  return data;
}

export function travelData(submittedAt: Date, forced?: { reason?: string; shortDelay?: boolean }) {
  const reason = forced?.reason ?? faker.helpers.arrayElement(["medical", "baggage_loss", "trip_cancellation", "flight_delay"]);
  const start = daysBefore(submittedAt, 5, 40);
  const end = new Date(start.getTime() + faker.number.int({ min: 4, max: 20 }) * 86400000);
  const eventDate = new Date(Math.min(start.getTime() + 2 * 86400000, submittedAt.getTime() - 86400000));
  const data: Record<string, unknown> = {
    destination_country: faker.helpers.arrayElement(["Thailand", "United Arab Emirates", "Singapore", "France", "Japan", "United Kingdom", "Australia"]),
    trip_start: iso(start),
    trip_end: iso(end),
    incident_date: iso(eventDate),
    claim_reason: reason,
    declaration: true,
  };
  if (reason === "medical") Object.assign(data, { hospital_name: `${faker.location.city()} General Hospital`, diagnosis: faker.helpers.arrayElement(["Acute gastroenteritis", "Fractured wrist", "Dengue fever", "Appendicitis"]), medical_expenses: round(faker.number.int({ min: 20000, max: 400000 })) });
  if (reason === "baggage_loss") {
    Object.assign(data, {
      airline: faker.helpers.arrayElement(["SkyIndigo", "AirVista", "Jetwing", "BlueHorizon"]),
      baggage_items: Array.from({ length: faker.number.int({ min: 1, max: 4 }) }, () => ({ item: faker.helpers.arrayElement(["Suitcase", "Camera", "Clothes", "Shoes", "Headphones"]), value: round(faker.number.int({ min: 2000, max: 40000 }), 100) })),
    });
    if (faker.datatype.boolean(0.5)) data.pir_number = `PIR${faker.string.alphanumeric({ length: 8, casing: "upper" })}`;
  }
  if (reason === "trip_cancellation") Object.assign(data, { cancellation_reason: faker.helpers.arrayElement(["illness", "family_emergency", "visa_rejection", "other"]), non_refundable_amount: round(faker.number.int({ min: 15000, max: 180000 })) });
  if (reason === "flight_delay") Object.assign(data, { delay_hours: forced?.shortDelay ? faker.number.int({ min: 2, max: 5 }) : faker.number.int({ min: 6, max: 30 }), delay_expenses: round(faker.number.int({ min: 2000, max: 25000 }), 100) });
  return data;
}

export function healthData(submittedAt: Date) {
  const admission = daysBefore(submittedAt, 3, 25);
  const treatment = faker.helpers.arrayElement(["hospitalisation", "daycare", "surgery"]);
  const data: Record<string, unknown> = {
    patient_name: faker.person.fullName(),
    relationship: faker.helpers.arrayElement(["self", "spouse", "child", "parent"]),
    incident_date: iso(admission),
    discharge_date: iso(new Date(admission.getTime() + faker.number.int({ min: 1, max: 6 }) * 86400000)),
    hospital_name: `${faker.helpers.arrayElement(["Sunrise", "Lotus", "CityCare", "Apex"])} Hospital, ${faker.location.city()}`,
    treatment_type: treatment,
    bills: Array.from({ length: faker.number.int({ min: 2, max: 4 }) }, () => ({
      bill_type: faker.helpers.arrayElement(["room", "pharmacy", "diagnostics", "doctor"]),
      amount: round(faker.number.int({ min: 5000, max: treatment === "surgery" ? 220000 : 90000 })),
    })),
    copay_percent: faker.helpers.arrayElement([0, 0, 10, 20]),
    declaration: true,
  };
  if (treatment === "surgery") data.surgery_name = faker.helpers.arrayElement(["Knee replacement", "Cataract surgery", "Appendectomy", "Angioplasty"]);
  return data;
}
