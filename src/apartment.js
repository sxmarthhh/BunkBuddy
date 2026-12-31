export const areas = [
  "Eshwar Nagar",
  "End Point Road",
  "KMC",
  "Manipal Lake",
  "Mandavi",
  "Saralebettu",
  "Syndicate Circle",
  "Tiger Circle",
  "Vidyarthi Nagar",
  "Other",
];
export const statuses = ["Have a flat", "Looking together"];
export const layouts = ["1 BHK", "2 BHK", "3 BHK", "4 BHK", "PG"];
export const furnishings = [
  "Fully furnished",
  "Semi-furnished",
  "Unfurnished",
  "Flexible",
];
export const bedrooms = ["Private", "Shared", "Either"];
export const mateCounts = ["1", "2", "3", "4", "5", "6"];
export const costs = {
  deposit: "Security deposit",
  brokerage: "Brokerage",
  maintenance: "Maintenance",
  electricity: "Electricity",
  wifi: "Wi-Fi",
};
export const emptyFlat = {
  status: statuses[0],
  area: "",
  building: "",
  bhk: "2 BHK",
  rent: "",
  budget: "",
  mates: "1",
  furnishing: "Fully furnished",
  bedroom: "Private",
  move: "",
  wants: "",
  deposit: "",
  brokerage: "",
  maintenance: "",
  electricity: "",
  wifi: "",
};
export const portalOf = (p) => (p.flat ? "apartment" : "hostel");
export const rupees = (value) => "₹" + Number(value).toLocaleString("en-IN");
export const price = (f) => (f.status === statuses[0] ? f.rent : f.budget);
export const moveDate = (f) =>
  new Date(f.move + "T00:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const charge = (f) =>
  (f.status === statuses[0] ? "" : "Up to ") + rupees(price(f)) + "/mo";
export function publicTextError(f) {
  if (!/^[A-Za-z][A-Za-z .-]{1,47}$/.test(f.area.trim()))
    return "Enter a general locality using letters, spaces, dots or hyphens.";
  if (
    /[^A-Za-z0-9 .,!?'()&/+-]/.test(f.wants) ||
    f.wants.replace(/\D/g, "").length > 2 ||
    /www\.|https?[:/]|[a-z0-9]\.[a-z]{2,}|\b(insta(gram)?|telegram|whats[ ]?app|snapchat|gmail|email|phone|contact me|my name|address|house no|flat no|room no)\b/i.test(
      f.area + " " + f.wants,
    )
  )
    return "Keep public text anonymous. Use English letters, simple punctuation and at most two digits. Remove contact details, links and exact addresses.";
  return "";
}
export function apartmentFilter(flat, k, value) {
  switch (k) {
    case "low":
      return +price(flat) >= +value;
    case "high":
      return +price(flat) <= +value;
    case "move":
      return flat.move <= value;
    default:
      return flat[k] === value;
  }
}
export function anonymousFlat(flat) {
  return Object.fromEntries(
    Object.keys(emptyFlat)
      .filter((k) => k !== "building")
      .map((k) => [k, flat[k]]),
  );
}
