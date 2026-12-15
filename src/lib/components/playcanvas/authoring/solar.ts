export const DEFAULT_SHADOW_INTENSITY = 0.68;

export type SunSettings = {
	enabled: boolean;
	date: string;
	minutesUTC: number;
	castShadows?: boolean;
	shadowIntensity?: number;
	showPath?: boolean;
	showInReader?: boolean;
};
export type ViewportSolar = {
	latitude: number;
	longitude: number;
	date: string;
	minutesUTC: number;
	heading: number;
};
export type SolarPosition = {
	azimuth: number | null;
	elevation: number;
	east: number;
	north: number;
	up: number;
};

export function validCoordinates(latitude: number | null, longitude: number | null): boolean {
	return (
		latitude !== null &&
		longitude !== null &&
		Number.isFinite(latitude) &&
		Number.isFinite(longitude) &&
		Math.abs(latitude) <= 90 &&
		Math.abs(longitude) <= 180
	);
}

export function validSolarDate(date: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return false;
	const time = Date.parse(`${date}T00:00:00Z`);
	return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date;
}

/**
 * NOAA's approximate fractional-year equation of time and solar declination:
 * https://gml.noaa.gov/grad/solcalc/solareqns.PDF
 * Geometric solar centre only: no refraction, terrain, weather or survey accuracy.
 * The east/north/up form avoids dividing by cos(latitude) at the poles.
 */
export function solarPosition(
	latitude: number | null,
	longitude: number | null,
	date: string,
	minutesUTC: number
): SolarPosition | null {
	if (
		!validCoordinates(latitude, longitude) ||
		!validSolarDate(date) ||
		!Number.isFinite(minutesUTC) ||
		minutesUTC < 0 ||
		minutesUTC >= 1440
	)
		return null;
	const rad = Math.PI / 180;
	const year = Number(date.slice(0, 4));
	const days = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 366 : 365;
	const day =
		(Date.parse(`${date}T00:00:00Z`) - Date.parse(`${date.slice(0, 4)}-01-01T00:00:00Z`)) /
		86400000;
	const gamma = ((2 * Math.PI) / days) * (day + (minutesUTC / 60 - 12) / 24);
	const equationOfTime =
		229.18 *
		(0.000075 +
			0.001868 * Math.cos(gamma) -
			0.032077 * Math.sin(gamma) -
			0.014615 * Math.cos(2 * gamma) -
			0.040849 * Math.sin(2 * gamma));
	const declination =
		0.006918 -
		0.399912 * Math.cos(gamma) +
		0.070257 * Math.sin(gamma) -
		0.006758 * Math.cos(2 * gamma) +
		0.000907 * Math.sin(2 * gamma) -
		0.002697 * Math.cos(3 * gamma) +
		0.00148 * Math.sin(3 * gamma);
	const hourAngle = (minutesUTC / 4 + equationOfTime / 4 + longitude! - 180) * rad;
	const lat = latitude! * rad;
	const east = -Math.cos(declination) * Math.sin(hourAngle);
	const north =
		Math.cos(lat) * Math.sin(declination) -
		Math.sin(lat) * Math.cos(declination) * Math.cos(hourAngle);
	const up =
		Math.sin(lat) * Math.sin(declination) +
		Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle);
	return {
		azimuth: Math.hypot(east, north) < 1e-8 ? null : (Math.atan2(east, north) / rad + 360) % 360,
		elevation: Math.asin(Math.max(-1, Math.min(1, up))) / rad,
		east,
		north,
		up
	};
}

/**
 * Invert the map placement's horizontal transform: E = cos(h)x - sin(h)z,
 * N = -sin(h)x - cos(h)z. +Y is up; heading is the clockwise bearing of -Z.
 */
export function worldSunDirection(solar: ViewportSolar, position: SolarPosition) {
	const heading = ((solar.heading % 360) * Math.PI) / 180;
	return [
		position.east * Math.cos(heading) - position.north * Math.sin(heading),
		position.up,
		-position.east * Math.sin(heading) - position.north * Math.cos(heading)
	] as [number, number, number];
}

export function solarTime(minutesUTC: number): string {
	if (!Number.isInteger(minutesUTC) || minutesUTC < 0 || minutesUTC > 1439)
		return 'Invalid UTC time';
	return `${String(Math.floor(minutesUTC / 60)).padStart(2, '0')}:${String(minutesUTC % 60).padStart(2, '0')} UTC`;
}
