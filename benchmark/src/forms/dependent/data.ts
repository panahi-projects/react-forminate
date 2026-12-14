export const COUNTRIES = [
  { value: "us", label: "United States" },
  { value: "de", label: "Germany" },
  { value: "jp", label: "Japan" },
  { value: "fr", label: "France" },
  { value: "br", label: "Brazil" },
];

export const CITIES_BY_COUNTRY: Record<string, string[]> = {
  us: ["New York", "Los Angeles", "Chicago", "Houston", "Seattle"],
  de: ["Berlin", "Munich", "Hamburg", "Cologne", "Frankfurt"],
  jp: ["Tokyo", "Osaka", "Kyoto", "Nagoya", "Sapporo"],
  fr: ["Paris", "Lyon", "Marseille", "Toulouse", "Nice"],
  br: ["São Paulo", "Rio de Janeiro", "Brasília", "Salvador", "Fortaleza"],
};
