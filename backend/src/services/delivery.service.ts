import { env } from '../config/env';
import { getStoreSettings } from './cms.service';
import { BadRequestError } from '../utils/appError';

export interface StructuredAddressComponents {
  streetAddress?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

interface Coordinates {
  lat: number;
  lng: number;
  label: string;
  source: 'google-maps' | 'coordinates' | 'nominatim' | 'local-directory';
  addressComponents?: StructuredAddressComponents;
}

const PINCODE_COORDINATES: Record<string, { lat: number; lng: number; label: string }> = {
  '712258': { lat: 22.656358, lng: 88.3483971, label: 'Uttarpara, Hooghly, West Bengal 712258' },
  '712232': { lat: 22.7005, lng: 88.3481, label: 'Konnagar, Hooghly, West Bengal 712232' },
  '712235': { lat: 22.6812, lng: 88.3422, label: 'Hindmotor, Hooghly, West Bengal 712235' },
  '711202': { lat: 22.6485, lng: 88.3442, label: 'Bally, Howrah, West Bengal 711202' },
  '711201': { lat: 22.6401, lng: 88.3449, label: 'Belur, Howrah, West Bengal 711201' },
  '700035': { lat: 22.6435, lng: 88.3775, label: 'Baranagar, Kolkata, West Bengal 700035' },
  '700050': { lat: 22.6256, lng: 88.3778, label: 'Sinthee, Kolkata, West Bengal 700050' },
  '711101': { lat: 22.5898, lng: 88.3292, label: 'Howrah Maidan, West Bengal 711101' },
  '700001': { lat: 22.5726, lng: 88.3639, label: 'BBD Bagh, Kolkata, West Bengal 700001' },
  '700016': { lat: 22.5535, lng: 88.3521, label: 'Park Street, Kolkata, West Bengal 700016' },
  '700091': { lat: 22.5726, lng: 88.431, label: 'Salt Lake Sector V, Kolkata, West Bengal 700091' },
  '700156': { lat: 22.5867, lng: 88.475, label: 'New Town, Kolkata, West Bengal 700156' },
  '400001': { lat: 18.9388, lng: 72.8354, label: 'Fort, Mumbai, Maharashtra 400001' },
  '110001': { lat: 28.6328, lng: 77.2197, label: 'Connaught Place, New Delhi 110001' },
  '560001': { lat: 12.9716, lng: 77.5946, label: 'MG Road, Bengaluru, Karnataka 560001' },
};

const CITY_KEYWORD_COORDINATES: Array<{ keyword: string; lat: number; lng: number; label: string }> = [
  { keyword: 'uttarpara', lat: 22.656358, lng: 88.3483971, label: 'Uttarpara, Hooghly, West Bengal' },
  { keyword: 'konnagar', lat: 22.7005, lng: 88.3481, label: 'Konnagar, Hooghly, West Bengal' },
  { keyword: 'bally', lat: 22.6485, lng: 88.3442, label: 'Bally, Howrah, West Bengal' },
  { keyword: 'park street', lat: 22.5535, lng: 88.3521, label: 'Park Street, Kolkata' },
  { keyword: 'salt lake', lat: 22.5726, lng: 88.431, label: 'Salt Lake, Kolkata' },
  { keyword: 'new town', lat: 22.5867, lng: 88.475, label: 'New Town, Kolkata' },
  { keyword: 'delhi', lat: 28.6328, lng: 77.2197, label: 'New Delhi' },
  { keyword: 'mumbai', lat: 18.9388, lng: 72.8354, label: 'Mumbai, Maharashtra' },
  { keyword: 'bengaluru', lat: 12.9716, lng: 77.5946, label: 'Bengaluru, Karnataka' },
];

interface GoogleGeocodeResponse {
  status: string;
  results?: Array<{
    formatted_address?: string;
    geometry?: {
      location?: {
        lat: number;
        lng: number;
      };
    };
    address_components?: Array<{
      long_name: string;
      short_name: string;
      types: string[];
    }>;
  }>;
}

function parseGoogleAddressComponents(
  components: Array<{ long_name: string; short_name: string; types: string[] }> = [],
  formattedAddress?: string
): StructuredAddressComponents {
  const find = (...types: string[]) =>
    components.find((c) => types.some((t) => c.types.includes(t)))?.long_name;

  const streetNumber = find('street_number', 'premise', 'subpremise');
  const route = find('route');
  const sublocality = find('sublocality_level_1', 'sublocality', 'neighborhood');
  const city = find('locality', 'administrative_area_level_2');
  const state = find('administrative_area_level_1');
  const pincode = find('postal_code');

  const streetParts = [streetNumber, route, sublocality].filter(Boolean);
  return {
    streetAddress:
      streetParts.length > 0
        ? streetParts.join(', ')
        : formattedAddress
        ? formattedAddress.split(',').slice(0, 2).join(',').trim()
        : undefined,
    city,
    state,
    pincode,
  };
}

async function queryGoogleMapsGeocode(queryParams: string): Promise<GoogleGeocodeResponse | null> {
  if (!env.integrations.googleMapsConfigured) return null;

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?${queryParams}&key=${encodeURIComponent(
      env.GOOGLE_MAPS_API_KEY
    )}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;

    const json = (await res.json()) as GoogleGeocodeResponse;
    if (json.status === 'OK' && Array.isArray(json.results) && json.results.length > 0) {
      return json;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Calculates straight-line (Haversine) distance in kilometers between two GPS points.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Earth mean radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Resolves an address/pincode or live GPS coordinates via Google Maps Geocoding API (when configured),
 * OpenStreetMap Nominatim (non-test environments), or local directory fallback.
 */
export async function geocodeAddress(params: {
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  lat?: number;
  lng?: number;
}): Promise<Coordinates> {
  // 1. Live GPS coordinates provided -> optionally reverse-geocode via Google Maps / Nominatim
  if (typeof params.lat === 'number' && typeof params.lng === 'number') {
    const googleReverse = await queryGoogleMapsGeocode(
      `latlng=${encodeURIComponent(`${params.lat},${params.lng}`)}`
    );
    if (googleReverse?.results?.[0]) {
      const top = googleReverse.results[0];
      return {
        lat: params.lat,
        lng: params.lng,
        label:
          top.formatted_address ||
          [params.address, params.city, params.pincode].filter(Boolean).join(', ') ||
          `GPS (${params.lat.toFixed(5)}, ${params.lng.toFixed(5)})`,
        source: 'google-maps',
        addressComponents: parseGoogleAddressComponents(
          top.address_components,
          top.formatted_address
        ),
      };
    }

    if (env.NODE_ENV !== 'test') {
      try {
        const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
          params.lat
        )}&lon=${encodeURIComponent(params.lng)}`;
        const nomRes = await fetch(nomUrl, {
          headers: { 'User-Agent': 'SaitronicsStorefront/1.0' },
          signal: AbortSignal.timeout(3500),
        });
        if (nomRes.ok) {
          const nomJson = (await nomRes.json()) as {
            display_name?: string;
            address?: {
              road?: string;
              suburb?: string;
              city?: string;
              town?: string;
              village?: string;
              state?: string;
              postcode?: string;
            };
          };
          if (nomJson.display_name) {
            return {
              lat: params.lat,
              lng: params.lng,
              label: nomJson.display_name,
              source: 'nominatim',
              addressComponents: {
                streetAddress: [nomJson.address?.road, nomJson.address?.suburb]
                  .filter(Boolean)
                  .join(', '),
                city: nomJson.address?.city || nomJson.address?.town || nomJson.address?.village,
                state: nomJson.address?.state,
                pincode: nomJson.address?.postcode,
              },
            };
          }
        }
      } catch {
        // Fallback to raw live coordinates cleanly
      }
    }

    return {
      lat: params.lat,
      lng: params.lng,
      label:
        [params.address, params.city, params.pincode].filter(Boolean).join(', ') ||
        `Live GPS (${params.lat.toFixed(5)}, ${params.lng.toFixed(5)})`,
      source: 'coordinates',
    };
  }

  const cleanPin = (params.pincode || '').trim();
  const queryText = [params.address, params.city, params.state, cleanPin]
    .filter(Boolean)
    .join(', ')
    .trim();

  // 2. Forward Geocoding via Google Maps API when GOOGLE_MAPS_API_KEY is configured
  if (queryText) {
    const googleForward = await queryGoogleMapsGeocode(
      `address=${encodeURIComponent(queryText)}&region=in`
    );
    const top = googleForward?.results?.[0];
    if (top?.geometry?.location) {
      return {
        lat: top.geometry.location.lat,
        lng: top.geometry.location.lng,
        label: top.formatted_address || queryText,
        source: 'google-maps',
        addressComponents: parseGoogleAddressComponents(
          top.address_components,
          top.formatted_address
        ),
      };
    }
  }

  // 3. Fallback: OpenStreetMap Nominatim (non-test environments)
  if (env.NODE_ENV !== 'test' && queryText) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(
        queryText
      )}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'SaitronicsStorefront/1.0' },
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const json = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
        if (Array.isArray(json) && json[0]) {
          return {
            lat: Number(json[0].lat),
            lng: Number(json[0].lon),
            label: json[0].display_name,
            source: 'nominatim',
          };
        }
      }
    } catch {
      // Fallback gracefully to local directory when Nominatim is unreachable
    }
  }

  // 4. Local Indian pincode & keyword directory fallback
  if (cleanPin && PINCODE_COORDINATES[cleanPin]) {
    return {
      ...PINCODE_COORDINATES[cleanPin],
      source: 'local-directory',
    };
  }

  const lowerQuery = queryText.toLowerCase();
  const keywordMatch = CITY_KEYWORD_COORDINATES.find((entry) => lowerQuery.includes(entry.keyword));
  if (keywordMatch) {
    return {
      lat: keywordMatch.lat,
      lng: keywordMatch.lng,
      label: keywordMatch.label,
      source: 'local-directory',
    };
  }

  if (/^\d{6}$/.test(cleanPin)) {
    if (cleanPin.startsWith('7122') || cleanPin.startsWith('7112')) {
      return {
        lat: 22.671,
        lng: 88.344,
        label: `Hooghly / Howrah Zone (${cleanPin})`,
        source: 'local-directory',
      };
    }
    return {
      lat: 22.5726,
      lng: 88.455,
      label: `Extended Service Area (${cleanPin})`,
      source: 'local-directory',
    };
  }

  throw new BadRequestError(
    'Unable to geocode delivery address. Please provide a valid 6-digit pincode or GPS coordinates.',
    undefined,
    'GEOCODING_FAILED'
  );
}

/**
 * Checks whether an address or live GPS coordinates fall within the showroom's configured straight-line delivery radius.
 */
export async function checkDeliveryRadius(params: {
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  lat?: number;
  lng?: number;
}) {
  const settings = await getStoreSettings();
  const radiusKm = settings.deliveryRadiusKm || 10;
  const showroomLat = settings.showroomLat ?? 22.656358;
  const showroomLng = settings.showroomLng ?? 88.3483971;

  const geocoded = await geocodeAddress(params);
  const distanceKm = haversineDistanceKm(showroomLat, showroomLng, geocoded.lat, geocoded.lng);
  const withinRadius = distanceKm <= radiusKm;

  return {
    withinRadius,
    eligible: withinRadius,
    distanceKm,
    radiusKm,
    lat: geocoded.lat,
    lng: geocoded.lng,
    resolvedAddress: geocoded.label,
    addressComponents: geocoded.addressComponents,
    geocodeSource: geocoded.source,
    googleMapsConfigured: env.integrations.googleMapsConfigured,
    googleMapsUrl: `https://www.google.com/maps/dir/?api=1&origin=${showroomLat},${showroomLng}&destination=${geocoded.lat},${geocoded.lng}`,
    canRequestDelivery: true,
    showroom: {
      name: settings.storeName,
      address: `${settings.address}, ${settings.city}, ${settings.state} - ${settings.pincode}`,
      lat: showroomLat,
      lng: showroomLng,
    },
  };
}
