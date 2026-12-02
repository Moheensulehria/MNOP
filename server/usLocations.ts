export interface USStateInfo {
  code: string;
  name: string;
  cities: string[];
}

export const US_STATES: USStateInfo[] = [
  { code: 'AL', name: 'Alabama', cities: ['Birmingham', 'Huntsville', 'Mobile', 'Montgomery', 'Tuscaloosa'] },
  { code: 'AK', name: 'Alaska', cities: ['Anchorage', 'Fairbanks', 'Juneau'] },
  { code: 'AZ', name: 'Arizona', cities: ['Chandler', 'Mesa', 'Phoenix', 'Scottsdale', 'Tucson'] },
  { code: 'AR', name: 'Arkansas', cities: ['Fayetteville', 'Fort Smith', 'Little Rock'] },
  { code: 'CA', name: 'California', cities: ['Fresno', 'Los Angeles', 'Oakland', 'Sacramento', 'San Diego', 'San Francisco', 'San Jose'] },
  { code: 'CO', name: 'Colorado', cities: ['Aurora', 'Boulder', 'Colorado Springs', 'Denver', 'Fort Collins'] },
  { code: 'CT', name: 'Connecticut', cities: ['Bridgeport', 'Hartford', 'New Haven', 'Stamford'] },
  { code: 'DE', name: 'Delaware', cities: ['Dover', 'Newark', 'Wilmington'] },
  { code: 'DC', name: 'District of Columbia', cities: ['Washington'] },
  { code: 'FL', name: 'Florida', cities: ['Fort Lauderdale', 'Jacksonville', 'Miami', 'Orlando', 'Tampa', 'West Palm Beach'] },
  { code: 'GA', name: 'Georgia', cities: ['Atlanta', 'Augusta', 'Columbus', 'Savannah'] },
  { code: 'HI', name: 'Hawaii', cities: ['Hilo', 'Honolulu', 'Kahului'] },
  { code: 'ID', name: 'Idaho', cities: ['Boise', 'Idaho Falls', 'Meridian'] },
  { code: 'IL', name: 'Illinois', cities: ['Aurora', 'Chicago', 'Naperville', 'Peoria', 'Rockford'] },
  { code: 'IN', name: 'Indiana', cities: ['Evansville', 'Fort Wayne', 'Indianapolis', 'South Bend'] },
  { code: 'IA', name: 'Iowa', cities: ['Cedar Rapids', 'Davenport', 'Des Moines'] },
  { code: 'KS', name: 'Kansas', cities: ['Kansas City', 'Overland Park', 'Topeka', 'Wichita'] },
  { code: 'KY', name: 'Kentucky', cities: ['Bowling Green', 'Lexington', 'Louisville'] },
  { code: 'LA', name: 'Louisiana', cities: ['Baton Rouge', 'Lafayette', 'New Orleans', 'Shreveport'] },
  { code: 'ME', name: 'Maine', cities: ['Bangor', 'Lewiston', 'Portland'] },
  { code: 'MD', name: 'Maryland', cities: ['Annapolis', 'Baltimore', 'Bethesda', 'Silver Spring'] },
  { code: 'MA', name: 'Massachusetts', cities: ['Boston', 'Cambridge', 'Springfield', 'Worcester'] },
  { code: 'MI', name: 'Michigan', cities: ['Ann Arbor', 'Detroit', 'Grand Rapids', 'Lansing'] },
  { code: 'MN', name: 'Minnesota', cities: ['Duluth', 'Minneapolis', 'Rochester', 'Saint Paul'] },
  { code: 'MS', name: 'Mississippi', cities: ['Biloxi', 'Gulfport', 'Jackson'] },
  { code: 'MO', name: 'Missouri', cities: ['Columbia', 'Kansas City', 'Springfield', 'St. Louis'] },
  { code: 'MT', name: 'Montana', cities: ['Billings', 'Bozeman', 'Missoula'] },
  { code: 'NE', name: 'Nebraska', cities: ['Lincoln', 'Omaha'] },
  { code: 'NV', name: 'Nevada', cities: ['Henderson', 'Las Vegas', 'Reno'] },
  { code: 'NH', name: 'New Hampshire', cities: ['Concord', 'Manchester', 'Nashua'] },
  { code: 'NJ', name: 'New Jersey', cities: ['Atlantic City', 'Jersey City', 'Newark', 'Trenton'] },
  { code: 'NM', name: 'New Mexico', cities: ['Albuquerque', 'Las Cruces', 'Santa Fe'] },
  { code: 'NY', name: 'New York', cities: ['Albany', 'Buffalo', 'New York City', 'Rochester', 'Syracuse'] },
  { code: 'NC', name: 'North Carolina', cities: ['Charlotte', 'Durham', 'Greensboro', 'Raleigh'] },
  { code: 'ND', name: 'North Dakota', cities: ['Bismarck', 'Fargo', 'Grand Forks'] },
  { code: 'OH', name: 'Ohio', cities: ['Cincinnati', 'Cleveland', 'Columbus', 'Dayton', 'Toledo'] },
  { code: 'OK', name: 'Oklahoma', cities: ['Norman', 'Oklahoma City', 'Tulsa'] },
  { code: 'OR', name: 'Oregon', cities: ['Bend', 'Eugene', 'Portland', 'Salem'] },
  { code: 'PA', name: 'Pennsylvania', cities: ['Allentown', 'Harrisburg', 'Philadelphia', 'Pittsburgh'] },
  { code: 'RI', name: 'Rhode Island', cities: ['Cranston', 'Providence', 'Warwick'] },
  { code: 'SC', name: 'South Carolina', cities: ['Charleston', 'Columbia', 'Greenville', 'Myrtle Beach'] },
  { code: 'SD', name: 'South Dakota', cities: ['Rapid City', 'Sioux Falls'] },
  { code: 'TN', name: 'Tennessee', cities: ['Chattanooga', 'Knoxville', 'Memphis', 'Nashville'] },
  { code: 'TX', name: 'Texas', cities: ['Austin', 'Dallas', 'El Paso', 'Fort Worth', 'Houston', 'San Antonio'] },
  { code: 'UT', name: 'Utah', cities: ['Ogden', 'Provo', 'Salt Lake City'] },
  { code: 'VT', name: 'Vermont', cities: ['Burlington', 'Montpelier'] },
  { code: 'VA', name: 'Virginia', cities: ['Arlington', 'Norfolk', 'Richmond', 'Virginia Beach'] },
  { code: 'WA', name: 'Washington', cities: ['Bellevue', 'Seattle', 'Spokane', 'Tacoma'] },
  { code: 'WV', name: 'West Virginia', cities: ['Charleston', 'Huntington', 'Morgantown'] },
  { code: 'WI', name: 'Wisconsin', cities: ['Green Bay', 'Madison', 'Milwaukee'] },
  { code: 'WY', name: 'Wyoming', cities: ['Casper', 'Cheyenne'] },
];

export function validateUSLocation(stateCode: string, city: string): { valid: boolean; stateName?: string; normalizedCity?: string } {
  const code = stateCode.trim().toUpperCase();
  const state = US_STATES.find((s) => s.code === code);
  if (!state) return { valid: false };
  const cleanCity = city.trim();
  const matchedCity = state.cities.find((c) => c.toLowerCase() === cleanCity.toLowerCase());
  if (!matchedCity) return { valid: false };
  return { valid: true, stateName: state.name, normalizedCity: matchedCity };
}
