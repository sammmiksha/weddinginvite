// The RSVP form's fields, shared by the invitation (src/components/Rsvp.tsx) and the RSVP server
// (rsvp/server). Edit this list to change what guests are asked. `sensitive` fields are encrypted on the server,
// never sent back to the guest unmasked, shown to hosts only with the separate permission, and deleted
// RETENTION_DAYS after the wedding.

export type FieldType = "count" | "choice" | "text" | "date" | "time" | "yesno" | "people";

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  sensitive: boolean;
  required?: boolean;
  options?: readonly string[];
  maxLength?: number;
  /** only asked when another field has one of these values */
  when?: { field: string; in: readonly string[] };
  placeholder?: string;
}

export const MEALS = ["Veg", "Jain", "No onion-garlic"] as const;
export const TRAVEL_MODES = ["Flight", "Train", "Car", "Bus"] as const;

/** Asked only when the guest is attending; guest count and meal choice always come first. */
export const RSVP_FIELDS: readonly FieldDef[] = [
  { name: "guests", label: "Number of guests", type: "count", sensitive: false, required: true },
  { name: "meal", label: "Meal choice", type: "choice", sensitive: false, required: true, options: MEALS },
  { name: "people", label: "Who's coming with you", type: "people", sensitive: false, maxLength: 60 },
  { name: "travelMode", label: "Travelling by", type: "choice", sensitive: false, options: TRAVEL_MODES },
  { name: "travelFrom", label: "Travelling from", type: "text", sensitive: false, maxLength: 60, placeholder: "City" },
  { name: "arrivalDate", label: "Arriving on", type: "date", sensitive: false },
  { name: "arrivalTime", label: "Arrival time", type: "time", sensitive: false },
  { name: "departureDate", label: "Leaving on", type: "date", sensitive: false },
  { name: "departureTime", label: "Departure time", type: "time", sensitive: false },
  {
    name: "ticket",
    label: "Flight / train number or PNR",
    type: "text",
    sensitive: true,
    maxLength: 20,
    when: { field: "travelMode", in: ["Flight", "Train"] },
  },
  { name: "pickup", label: "Need a pickup from the airport or station?", type: "yesno", sensitive: false, when: { field: "travelMode", in: ["Flight", "Train", "Bus"] } },
];

/** Date pickers open around the wedding (14–16 Feb 2027). */
export const DATE_RANGE = { min: "2027-02-08", max: "2027-02-22" };

/** A guest's answer as the guest sends it: plain strings; `people` is "Name (relation)" lines joined by "\n". */
export interface RsvpAnswer {
  attending: boolean;
  fields: Record<string, string>;
}

/** Sensitive values as the guest sees them again: all but the last two characters hidden. */
export function mask(value: string) {
  if (!value) return "";
  return value.length <= 4 ? "••••" : `${"•".repeat(Math.min(8, value.length - 2))}${value.slice(-2)}`;
}
