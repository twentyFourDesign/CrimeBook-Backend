import { NIGERIAN_STATES } from "./states";

type Point = readonly [latitude: number, longitude: number];

/**
 * Middle of each state and of the local government areas used in the archive,
 * from the GRID3 Nigeria boundaries (grid3.org), read 2026-12-30.
 * They say which area an incident was in, never where in it.
 */
const STATE_POINTS: Record<(typeof NIGERIAN_STATES)[number], Point> = {
  "Abia": [5.4529, 7.5249],
  "Adamawa": [9.3137, 12.4062],
  "Akwa Ibom": [4.9062, 7.8553],
  "Anambra": [6.2146, 6.932],
  "Bauchi": [10.7775, 9.9999],
  "Bayelsa": [4.7725, 6.0694],
  "Benue": [7.336, 8.7379],
  "Borno": [11.8936, 13.1605],
  "Cross River": [5.8732, 8.602],
  "Delta": [5.7056, 5.9371],
  "Ebonyi": [6.265, 8.0138],
  "Edo": [6.6343, 5.9307],
  "Ekiti": [7.719, 5.311],
  "Enugu": [6.5369, 7.4357],
  "Federal Capital Territory": [8.8941, 7.1861],
  "Gombe": [10.3646, 11.1936],
  "Imo": [5.5709, 7.0609],
  "Jigawa": [12.229, 9.5611],
  "Kaduna": [10.377, 7.7086],
  "Kano": [11.7475, 8.5245],
  "Katsina": [12.3879, 7.6376],
  "Kebbi": [11.7182, 4.5113],
  "Kogi": [7.736, 6.6861],
  "Kwara": [8.962, 4.3921],
  "Lagos": [6.5222, 3.6015],
  "Nasarawa": [8.4997, 8.1997],
  "Niger": [9.93, 5.6],
  "Ogun": [6.9964, 3.4688],
  "Ondo": [6.914, 5.1479],
  "Osun": [7.5627, 4.5191],
  "Oyo": [8.1583, 3.6136],
  "Plateau": [9.2183, 9.5175],
  "Rivers": [4.8416, 6.9106],
  "Sokoto": [13.0566, 5.3182],
  "Taraba": [7.991, 10.7748],
  "Yobe": [12.3008, 11.4298],
  "Zamfara": [12.1209, 6.2226],
};

const LGA_POINTS: Record<string, Point> = {
  "Adamawa/Gombi": [10.1893, 12.4725],
  "Adamawa/Hong": [10.3072, 12.9285],
  "Adamawa/Madagali": [10.8148, 13.5215],
  "Akwa Ibom/Essien Udim": [5.106, 7.6465],
  "Akwa Ibom/Ini": [5.3893, 7.7533],
  "Anambra/Ekwusigo": [5.9883, 6.8294],
  "Bauchi/Alkaleri": [9.8731, 10.4809],
  "Borno/Askira/Uba": [10.6626, 12.9422],
  "Borno/Gubio": [12.6582, 12.7685],
  "Borno/Jere": [11.9468, 13.1671],
  "Cross River/Akpabuyo": [4.9433, 8.4844],
  "Ebonyi/Ishielu": [6.417, 7.8066],
  "Edo/Igueben": [6.5151, 6.2423],
  "Enugu/Uzo-Uwani": [6.7154, 7.1303],
  "Jigawa/Taura": [12.2687, 9.3748],
  "Ogun/Obafemi-Owode": [7.012, 3.5011],
  "Taraba/Ardo-Kola": [8.8278, 11.1707],
  "Yobe/Geidam": [12.6796, 12.1103],
};

/** The most exact area that can go on a map. An LGA without a known point falls back to its state. */
export function mapArea(state: string, lga: string | null) {
  const lgaPoint = lga ? LGA_POINTS[`${state}/${lga}`] : undefined;
  if (lga && lgaPoint) return { level: "LGA" as const, name: lga, latitude: lgaPoint[0], longitude: lgaPoint[1] };
  const point = STATE_POINTS[state as (typeof NIGERIAN_STATES)[number]];
  if (!point) return null;
  return { level: "STATE" as const, name: state, latitude: point[0], longitude: point[1] };
}
